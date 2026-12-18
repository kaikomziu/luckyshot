// パーティ（Supabase Realtime）と WebRTC メッシュ接続
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://kifnzvktwbomxthzvvgy.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtpZm56dmt0d2JvbXh0aHp2dmd5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4MzgxMzgsImV4cCI6MjA5MzQxNDEzOH0.M7nXP-u--6J_6rRpgz1cJj21_7KX6MtfTmZy77Xf_IE';
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];

let sb = null;
function client() { return sb ||= createClient(SUPABASE_URL, SUPABASE_KEY); }

export class Net {
  constructor() {
    this.id = Math.random().toString(36).slice(2, 10);
    this.joinedAt = Date.now();
    this.code = null;
    this.ch = null;
    this.members = {};   // id -> presence 情報
    this.peers = {};     // id -> { pc, dc }
    this.handlers = {};  // 種類 -> 関数
    this.onMembers = () => {};
    this.onStart = () => {};
    this.me = {};
  }
  on(t, fn) { this.handlers[t] = fn; }

  get inParty() { return !!this.ch; }
  get leaderId() {
    const list = Object.entries(this.members).sort((a, b) => a[1].joinedAt - b[1].joinedAt || (a[0] < b[0] ? -1 : 1));
    return list.length ? list[0][0] : this.id;
  }
  get isLeader() { return this.leaderId === this.id; }

  async join(code, me) {
    await this.leave();
    this.code = code.toUpperCase();
    this.me = { ...me, joinedAt: this.joinedAt };
    const ch = client().channel('luckyshot-' + this.code, { config: { presence: { key: this.id }, broadcast: { self: false } } });
    this.ch = ch;
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState();
      this.members = {};
      for (const [k, arr] of Object.entries(st)) if (arr[0]) this.members[k] = arr[0];
      // 自分より id が大きい相手には自分から接続する
      for (const pid of Object.keys(this.members)) {
        if (pid !== this.id && !this.peers[pid] && this.id < pid) this.connect(pid, true);
      }
      for (const pid of Object.keys(this.peers)) if (!this.members[pid]) this.drop(pid);
      this.onMembers(this.members);
    });
    ch.on('broadcast', { event: 'sig' }, ({ payload }) => { if (payload.to === this.id) this.signal(payload); });
    ch.on('broadcast', { event: 'start' }, ({ payload }) => this.onStart(payload));
    await new Promise((res, rej) => ch.subscribe(async s => {
      if (s === 'SUBSCRIBED') { await ch.track(this.me); res(); }
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') rej(new Error(s));
    }));
  }

  async update(me) { this.me = { ...this.me, ...me }; if (this.ch) await this.ch.track(this.me); }

  async leave() {
    for (const pid of Object.keys(this.peers)) this.drop(pid);
    if (this.ch) { await this.ch.unsubscribe(); client().removeChannel(this.ch); }
    this.ch = null; this.code = null; this.members = {};
    this.onMembers(this.members);
  }

  startMatch(info) {
    if (this.ch) this.ch.send({ type: 'broadcast', event: 'start', payload: info });
    this.onStart(info);
  }

  connect(pid, initiator) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const peer = { pc, dc: null };
    this.peers[pid] = peer;
    pc.onicecandidate = e => { if (e.candidate) this.sig(pid, { ice: e.candidate }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.drop(pid); };
    const setup = dc => {
      peer.dc = dc;
      dc.onmessage = e => {
        const m = JSON.parse(e.data);
        const h = this.handlers[m.t];
        if (h) h(m, pid);
      };
      dc.onopen = () => this.onMembers(this.members);
    };
    if (initiator) {
      setup(pc.createDataChannel('g', { ordered: true }));
      pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => this.sig(pid, { sdp: pc.localDescription }));
    } else {
      pc.ondatachannel = e => setup(e.channel);
    }
    return peer;
  }

  sig(to, data) { this.ch?.send({ type: 'broadcast', event: 'sig', payload: { from: this.id, to, ...data } }); }

  async signal(p) {
    let peer = this.peers[p.from];
    if (!peer) peer = this.connect(p.from, false);
    const pc = peer.pc;
    try {
      if (p.sdp) {
        await pc.setRemoteDescription(p.sdp);
        if (p.sdp.type === 'offer') {
          await pc.setLocalDescription(await pc.createAnswer());
          this.sig(p.from, { sdp: pc.localDescription });
        }
        for (const c of peer.pending || []) await pc.addIceCandidate(c);
        peer.pending = [];
      } else if (p.ice) {
        if (pc.remoteDescription) await pc.addIceCandidate(p.ice);
        else (peer.pending ||= []).push(p.ice);
      }
    } catch (e) { console.warn('signal', e); }
  }

  drop(pid) {
    const p = this.peers[pid];
    if (!p) return;
    try { p.pc.close(); } catch {}
    delete this.peers[pid];
    this.handlers.leave?.({ t: 'leave' }, pid);
  }

  connected(pid) { return this.peers[pid]?.dc?.readyState === 'open'; }

  send(obj) {
    const s = JSON.stringify(obj);
    for (const p of Object.values(this.peers)) if (p.dc?.readyState === 'open') p.dc.send(s);
  }
  sendTo(pid, obj) {
    const p = this.peers[pid];
    if (p?.dc?.readyState === 'open') p.dc.send(JSON.stringify(obj));
  }
}
