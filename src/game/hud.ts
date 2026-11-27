// The screens: the title and how to play, the job and its stars, the clock, the tool bar, the
// crosshair (it says when a tool can't touch what it's on), a line of advice, and the results.

import { BRIDGE_CLEAN, BRIDGE_STARS } from '../level/bridge.ts';
import { DISASTERS, LEVEL, LEVEL_INDEX, LEVELS, NEXT_LEVEL } from '../level/level.ts';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/noto-sans-kr/korean-400.css';
import '@fontsource/noto-sans-kr/korean-700.css';
import { LIMITS, type ToolId, TOOLS } from './tools.ts';

const CSS = `
:root { --ink: #f6efe2; --dim: rgba(246,239,226,0.68); --amber: #f2a541; --rust: #c8553d; --panel: rgba(20,18,16,0.58); --edge: rgba(255,240,215,0.14); }
#hud { position: fixed; inset: 0; pointer-events: none; color: var(--ink); font-family: Inter, 'Noto Sans KR', system-ui, sans-serif; user-select: none; }
#hud .h { font-family: 'Barlow Condensed', 'Noto Sans KR', Impact, sans-serif; text-transform: uppercase; letter-spacing: 0.04em; }
#job { position: absolute; left: 22px; top: 18px; width: 330px; padding: 14px 16px 12px; background: var(--panel); border: 1px solid var(--edge); border-radius: 12px; backdrop-filter: blur(6px); }
#job .t { font-size: 26px; font-weight: 700; line-height: 1; }
#job .b { margin: 5px 0 10px; font-size: 13px; color: var(--dim); line-height: 1.4; }
#job .bar { position: relative; height: 9px; border-radius: 5px; background: rgba(255,255,255,0.12); }
#job .fill { position: absolute; left: 0; top: 0; bottom: 0; width: 0; border-radius: 5px; background: linear-gradient(90deg, #c8553d, #f2a541); transition: width 300ms ease-out; }
#job .tick { position: absolute; top: -13px; transform: translateX(-50%); font-size: 13px; color: rgba(255,255,255,0.35); }
#job .tick.on { color: var(--amber); text-shadow: 0 0 8px rgba(242,165,65,0.8); }
#job .row { display: flex; justify-content: space-between; margin-top: 9px; font-size: 13px; font-weight: 600; }
#job .row span:last-child { color: var(--dim); font-weight: 400; }
#job.free .tick { display: none; }
#clock { position: absolute; left: 50%; top: 16px; transform: translateX(-50%); text-align: center; }
#clock .v { font-size: 44px; font-weight: 700; line-height: 1; text-shadow: 0 2px 10px rgba(0,0,0,0.45); font-variant-numeric: tabular-nums; }
#clock .l { font-size: 12px; color: var(--dim); letter-spacing: 0.2em; }
#clock.low .v { color: #ff7a5c; }
#bar { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); display: flex; gap: 8px; }
#bar .slot { position: relative; width: 88px; height: 66px; border-radius: 10px; background: var(--panel); border: 1px solid var(--edge); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; backdrop-filter: blur(6px); transition: transform 120ms, border-color 120ms; }
#bar .slot.on { border-color: var(--amber); transform: translateY(-4px); box-shadow: 0 0 0 1px rgba(242,165,65,0.35), 0 8px 22px rgba(0,0,0,0.35); }
#bar .slot svg { width: 28px; height: 28px; stroke: var(--ink); fill: none; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
#bar .slot.on svg { stroke: var(--amber); }
#bar .slot .n { font-size: 12px; font-weight: 600; }
#bar .slot .k { position: absolute; left: 7px; top: 4px; font-size: 11px; color: var(--dim); }
#bar .slot .c { position: absolute; right: 7px; top: 4px; font-size: 11px; font-weight: 600; color: var(--amber); }
#hint { position: absolute; left: 50%; bottom: 98px; transform: translateX(-50%); padding: 7px 14px; border-radius: 8px; background: rgba(20,18,16,0.45); font-size: 13.5px; white-space: nowrap; }
#hint b { color: var(--amber); font-weight: 600; }
#note { position: absolute; left: 50%; top: 60%; transform: translateX(-50%); font-size: 14px; padding: 7px 14px; border-radius: 8px; background: rgba(20,18,16,0.62); border: 1px solid rgba(242,165,65,0.45); opacity: 0; transition: opacity 200ms; white-space: nowrap; }
#note.on { opacity: 1; }
#toast { position: absolute; left: 50%; top: 22%; transform: translateX(-50%); font-size: 46px; font-weight: 700; color: var(--ink); text-shadow: 0 3px 16px rgba(0,0,0,0.6); opacity: 0; transition: opacity 300ms, transform 300ms; }
#toast.on { opacity: 1; transform: translateX(-50%) translateY(-6px); }
#toast small { display: block; font-size: 15px; letter-spacing: 0.25em; color: var(--amber); text-align: center; }
#cross { position: absolute; left: 50%; top: 50%; width: 30px; height: 30px; margin: -15px 0 0 -15px; }
#cross svg { width: 30px; height: 30px; overflow: visible; }
#cross .dot { fill: var(--ink); }
#cross .ring { fill: none; stroke: rgba(255,255,255,0.85); stroke-width: 2; }
#cross .prog { fill: none; stroke: var(--amber); stroke-width: 3; stroke-linecap: round; transform: rotate(-90deg); transform-origin: 15px 15px; }
#cross.no .ring { stroke: #ff7a5c; stroke-dasharray: 3 4; }
#cross .lab { position: absolute; left: 22px; top: 18px; font-size: 12px; color: var(--dim); white-space: nowrap; }
#card { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: radial-gradient(ellipse at 30% 40%, rgba(30,22,16,0.35), rgba(8,7,6,0.72)); pointer-events: auto; z-index: 5; }
#card[hidden] { display: none; }
#card .p { width: min(600px, 90vw); padding: 30px 34px 24px; border-radius: 18px; background: rgba(22,19,16,0.86); border: 1px solid var(--edge); box-shadow: 0 30px 90px rgba(0,0,0,0.5); color: var(--ink); font-family: Inter, 'Noto Sans KR', system-ui, sans-serif; }
#card h1 { margin: 0; font: 700 74px/0.9 'Barlow Condensed', 'Noto Sans KR', Impact, sans-serif; text-transform: uppercase; letter-spacing: 0.02em; }
#card h1 span { color: var(--amber); }
#card .sub { margin: 10px 0 18px; font-size: 15px; color: var(--dim); }
#card .lv { margin: 12px 0 -4px; font-size: 15px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--amber); }
#card ul { margin: 0 0 18px; padding: 0; list-style: none; display: grid; gap: 9px; }
#card li { font-size: 14.5px; line-height: 1.45; padding-left: 26px; position: relative; }
#card li::before { content: ''; position: absolute; left: 4px; top: 7px; width: 9px; height: 9px; border-radius: 2px; background: var(--amber); transform: rotate(45deg); }
#card li b { color: var(--amber); font-weight: 600; }
#card .keys { font-size: 12.5px; color: var(--dim); line-height: 1.7; margin-bottom: 18px; }
#card .keys kbd { display: inline-block; padding: 0 6px; border-radius: 4px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.15); font: 600 11.5px Inter, 'Noto Sans KR', sans-serif; color: var(--ink); }
#card .go { display: flex; gap: 10px; align-items: center; }
#card button { font: 700 20px 'Barlow Condensed', 'Noto Sans KR', sans-serif; text-transform: uppercase; letter-spacing: 0.06em; padding: 11px 26px; border-radius: 10px; border: none; background: var(--amber); color: #1d140a; cursor: pointer; }
#card button.alt { background: rgba(255,255,255,0.1); color: var(--ink); border: 1px solid var(--edge); }
#card button:hover { filter: brightness(1.08); }
#card button.padfocus { outline: 3px solid var(--ink); outline-offset: 3px; }
#card .credit { margin-top: 18px; font-size: 11.5px; color: rgba(246,239,226,0.5); }
#card .stars { font-size: 48px; letter-spacing: 6px; color: rgba(255,255,255,0.18); margin: 4px 0 8px; }
#card .stars b { color: var(--amber); font-weight: 400; text-shadow: 0 0 14px rgba(242,165,65,0.7); }
#card table { width: 100%; border-collapse: collapse; margin: 6px 0 20px; font-size: 14px; }
#card td { padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,0.08); }
#card td:last-child { text-align: right; font-weight: 600; }
#loading { position: fixed; inset: 0; z-index: 10; display: flex; align-items: flex-end; padding: 0 0 10vh 8vw; box-sizing: border-box; background: radial-gradient(ellipse at 70% 30%, #5b4632 0%, #261c14 50%, #110d0a 100%); color: var(--ink); font-family: Inter, 'Noto Sans KR', sans-serif; transition: opacity 500ms; }
#loading.done { opacity: 0; pointer-events: none; }
#loading h1 { margin: 0; font: 700 clamp(64px, 10vw, 120px)/0.85 'Barlow Condensed', 'Noto Sans KR', Impact, sans-serif; text-transform: uppercase; }
#loading h1 span { color: var(--amber); }
#loading .t { width: min(460px, 80vw); height: 6px; margin-top: 22px; border-radius: 3px; background: rgba(255,255,255,0.1); overflow: hidden; }
#loading .f { height: 100%; width: 0; background: linear-gradient(90deg, #c8553d, #f2a541); transition: width 300ms; }
#loading .s { margin-top: 10px; font-size: 13px; color: var(--dim); }
#loading .e { margin-top: 14px; max-width: 520px; font-size: 13.5px; line-height: 1.5; color: #ffb09a; }
`;

const ICON: Record<ToolId, string> = {
  sledge: '<svg viewBox="0 0 32 32"><path d="M8 26 L20 14"/><rect x="16" y="4" width="12" height="8" rx="1.5" transform="rotate(45 22 8)"/></svg>',
  charge: '<svg viewBox="0 0 32 32"><rect x="5" y="11" width="22" height="13" rx="2"/><path d="M13 11v13"/><path d="M22 11c0-4 3-6 6-6"/><circle cx="28" cy="5" r="1.4"/></svg>',
  cannon: '<svg viewBox="0 0 32 32"><path d="M4 18 L22 9 L25 15 L7 24 Z"/><circle cx="27" cy="9" r="2.6"/><path d="M10 22 L12 28"/></svg>',
  tornado: '<svg viewBox="0 0 32 32"><path d="M5 6h22"/><path d="M8 11h15"/><path d="M11 16h10"/><path d="M14 21h6"/><path d="M16 26h3"/></svg>',
  quake: '<svg viewBox="0 0 32 32"><path d="M3 17h5l2-8 3 16 3-13 2 8 2-3h9"/></svg>',
  fire: '<svg viewBox="0 0 32 32"><path d="M16 4c1 5 7 8 7 14a7 7 0 0 1-14 0c0-3 2-5 3-7 1 2 2 3 3 3 0-4 0-7 1-10z"/></svg>',
};
const NAME: Record<ToolId, string> = { sledge: '큰 망치', charge: '폭약', cannon: '대포', tornado: '토네이도', quake: '지진', fire: '불' };
const HINT: Record<ToolId, string> = {
  sledge: '<b>누르고 있다가</b> <b>떼면</b> 휘두릅니다. 벽돌, 널빤지, 유리, 기와를 부숩니다.',
  charge: '<b>클릭</b>으로 아무 곳에나 폭약을 붙입니다. <b>우클릭</b> 또는 <b>Q</b>로 모두 터뜨립니다.',
  cannon: '<b>클릭</b>으로 쇠공을 쏩니다. 벽을 뚫습니다.',
  tornado: '<b>클릭</b>으로 그곳에 토네이도를 보냅니다. <b>우클릭</b> 강도. <b>E</b> 들어올리기.',
  quake: '<b>클릭</b>으로 땅을 흔듭니다. <b>우클릭</b> 규모. <b>E</b> 지속 시간.',
  fire: '<b>클릭</b>으로 목재에 불을 붙입니다. <b>E</b>로 불을 끕니다.',
};

const PAD_HINT: Record<ToolId, string> = {
  sledge: '<b>{RT}를 누르고 있다가</b> <b>떼면</b> 휘두릅니다. 벽돌, 널빤지, 유리, 기와를 부숩니다.',
  charge: '<b>{RT}</b>로 아무 곳에나 폭약을 붙입니다. <b>{LT}</b> 또는 <b>{Y}</b>로 모두 터뜨립니다.',
  cannon: '<b>{RT}</b>로 쇠공을 쏩니다. 벽을 뚫습니다.',
  tornado: '<b>{RT}</b>로 그곳에 토네이도를 보냅니다. <b>{LT}</b> 강도. <b>{X}</b> 들어올리기.',
  quake: '<b>{RT}</b>로 땅을 흔듭니다. <b>{LT}</b> 규모. <b>{X}</b> 지속 시간.',
  fire: '<b>{RT}</b>로 목재에 불을 붙입니다. <b>{X}</b>로 불을 끕니다.',
};
/** The title card's keys, for a pad. */
export const PAD_KEYS = DISASTERS
  ? '<kbd>왼쪽 스틱</kbd> 이동 · <kbd>오른쪽 스틱</kbd> 시점 · <kbd>{RT}</kbd> 사용 · <kbd>{LB}</kbd> <kbd>{RB}</kbd> 도구 · <kbd>{LT}</kbd> 강도 또는 폭약 기폭 · <kbd>{X}</kbd> 다른 설정 · <kbd>{Back}</kbd> 시간대 · <kbd>{A}</kbd> 점프 · <kbd>{Start}</kbd> 일시정지'
  : '<kbd>왼쪽 스틱</kbd> 이동 · <kbd>오른쪽 스틱</kbd> 시점 · <kbd>{RT}</kbd> 사용 · <kbd>{LB}</kbd> <kbd>{RB}</kbd> 도구 · <kbd>{LT}</kbd> / <kbd>{Y}</kbd> 폭약 기폭 · <kbd>{A}</kbd> 점프 · <kbd>{LS}</kbd> 달리기 · <kbd>{Start}</kbd> 일시정지';

export interface Results {
  stars: number;
  mill: number;
  tower: boolean;
  welds: number;
  time: number;
  charges: number;
  balls: number;
}

export class Hud {
  readonly root: HTMLElement;
  private readonly el: Record<string, HTMLElement> = {};
  private toastT = 0;
  private stars: [number, number, number] = LEVEL === 'bridge' ? BRIDGE_STARS : [0.5, 0.75, 0.92];

  /** `tools`: the tools on the bar, in order (the job's three, or the Disasters mode's). */
  constructor(private readonly tools: ToolId[] = TOOLS) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    this.root = document.createElement('div');
    this.root.id = 'hud';
    this.root.innerHTML = `
      <div id="job"${DISASTERS ? ' class="free"' : ''}><div class="t h">${LEVELS[LEVEL_INDEX].name}</div><div class="b">${DISASTERS ? '재해 모드. 시간 제한도, 별도 없습니다.' : LEVELS[LEVEL_INDEX].brief}</div>
        <div class="bar"><div class="fill"></div></div>
        <div class="row"><span class="mill">${LEVEL === 'bridge' ? '상판' : '방앗간'} 0% 붕괴</span><span class="tower">${DISASTERS ? '' : LEVEL === 'bridge' ? `${BRIDGE_CLEAN}발 중 0발` : '급수탑 서 있음'}</span></div></div>
      <div id="clock" class="h"${DISASTERS ? ' hidden' : ''}><div class="v">3:00</div><div class="l">시간</div></div>
      <div id="cross"><svg viewBox="0 0 30 30"><circle class="ring" cx="15" cy="15" r="9"/><circle class="prog" cx="15" cy="15" r="13" stroke-dasharray="0 100"/><circle class="dot" cx="15" cy="15" r="1.6"/></svg><div class="lab"></div></div>
      <div id="note"></div>
      <div id="toast" class="h"></div>
      <div id="hint"></div>
      <div id="bar">${this.tools.map((t, i) => `<div class="slot" data-t="${t}"><span class="k">${i + 1}</span><span class="c"></span>${ICON[t]}<span class="n h">${NAME[t]}</span></div>`).join('')}</div>`;
    document.body.append(this.root);
    for (const id of ['job', 'clock', 'cross', 'note', 'toast', 'hint', 'bar']) this.el[id] = this.root.querySelector(`#${id}`) as HTMLElement;
    const card = document.createElement('div');
    card.id = 'card';
    card.hidden = true;
    document.body.append(card);
    this.el.card = card;
    const ticks = this.stars.map((s, i) => `<span class="tick" style="left:${s * 100}%">★</span>`).join('');
    this.el.job.querySelector('.bar')!.insertAdjacentHTML('beforeend', ticks);
  }

  /** Set while a pad is in use: fills {RT}... in pad words with its own names. Null: keyboard and mouse words. */
  padText: ((s: string) => string) | null = null;

  setTool(t: ToolId, charges: number, balls: number, placed: number, more: Partial<Record<ToolId, string>> = {}): void {
    this.el.bar.querySelectorAll<HTMLElement>('.slot').forEach((s) => {
      s.classList.toggle('on', s.dataset.t === t);
      const c = s.querySelector('.c') as HTMLElement;
      const text = s.dataset.t === 'charge' ? `${charges}${placed ? ` · ${placed}개 설치` : ''}` : s.dataset.t === 'cannon' ? `${balls}` : (more[s.dataset.t as ToolId] ?? '');
      if (c.textContent !== text) c.textContent = text;
    });
    this.el.hint.innerHTML = this.padText ? this.padText(PAD_HINT[t]) : HINT[t];
  }

  job(mill: number, tower: boolean): void {
    (this.el.job.querySelector('.fill') as HTMLElement).style.width = `${Math.min(100, mill * 100)}%`;
    // (The mill's second and third stars need the tower down too; the bridge's third needs it done cleanly)
    this.el.job.querySelectorAll('.tick').forEach((t, i) => t.classList.toggle('on', mill >= this.stars[i] && (i < (LEVEL === 'bridge' ? 2 : 1) || tower)));
    (this.el.job.querySelector('.mill') as HTMLElement).textContent = `${LEVEL === 'bridge' ? '상판' : '방앗간'} ${Math.round(mill * 100)}% 붕괴`;
    if (LEVEL === 'mill' && !DISASTERS) (this.el.job.querySelector('.tower') as HTMLElement).textContent = tower ? '급수탑 붕괴 ✓' : '급수탑 서 있음';
  }

  /** The Disasters mode's job card: a word on its right (the time of day). */
  word(text: string): void {
    const el = this.el.job.querySelector('.tower') as HTMLElement;
    if (el.textContent !== text) el.textContent = text;
  }

  /** The bridge's job card: how many charges and cannonballs have been used, against what the third star allows. */
  shots(used: number): void {
    if (DISASTERS) return;
    const el = this.el.job.querySelector('.tower') as HTMLElement;
    el.textContent = used <= BRIDGE_CLEAN ? `${BRIDGE_CLEAN}발 중 ${used}발` : `${used}발`;
  }

  clock(seconds: number): void {
    const s = Math.max(0, Math.ceil(seconds));
    (this.el.clock.querySelector('.v') as HTMLElement).textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    this.el.clock.classList.toggle('low', s <= 20);
  }

  cross(ok: boolean, progress: number, label: string): void {
    this.el.cross.classList.toggle('no', !ok);
    const c = 2 * Math.PI * 13;
    (this.el.cross.querySelector('.prog') as SVGElement).setAttribute('stroke-dasharray', `${(progress * c).toFixed(1)} ${c.toFixed(1)}`);
    (this.el.cross.querySelector('.lab') as HTMLElement).textContent = label;
  }

  note(text: string, on: boolean): void {
    this.el.note.textContent = text;
    this.el.note.classList.toggle('on', on && !!text);
  }

  toast(big: string, small = ''): void {
    this.el.toast.innerHTML = `${big}${small ? `<small>${small}</small>` : ''}`;
    this.el.toast.classList.add('on');
    this.toastT = 2.2;
  }

  update(dt: number): void {
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.el.toast.classList.remove('on');
    }
  }

  visible(on: boolean): void {
    this.root.style.display = on ? '' : 'none';
  }

  /** The title card: what this is and how to play. `onMode` goes to the Disasters mode, or back from it. */
  title(onStart: () => void, onLevel: () => void, onMode: () => void): void {
    const card = this.el.card;
    const level = `<div class="lv h">레벨 ${LEVEL_INDEX + 1} / ${LEVELS.length}</div>`;
    const other = `<button class="alt" id="level">레벨 ${LEVELS.indexOf(NEXT_LEVEL) + 1}: ${NEXT_LEVEL.name}</button><button class="alt" id="mode">${DISASTERS ? '점수 도전' : '재해 모드'}</button>`;
    if (DISASTERS) {
      card.innerHTML = `<div class="p">
      <h1>Timber<span>fall</span></h1>
      <div class="lv h">재해 모드</div>
      <div class="sub">${LEVELS[LEVEL_INDEX].name}, 시간 제한도 별도 없습니다. 모든 도구에 더해 날씨와 땅까지 다룰 수 있습니다.</div>
      <ul>
        <li><b>토네이도</b>: 클릭하면 한 줄기를 보냅니다. 우클릭으로 강도를 <b>EF0</b>에서 <b>EF5</b>까지 고릅니다.</li>
        <li><b>지진</b>: 클릭하면 땅이 흔들립니다. 우클릭으로 규모를 <b>5</b>에서 <b>9</b>까지 고릅니다.</li>
        ${LEVEL === 'bridge' ? '' : '<li><b>불</b>: 목재나 널빤지를 클릭해 불을 붙입니다. 불은 번집니다.</li>'}
        <li><b>T</b>로 시간대를 바꿉니다.</li>
      </ul>
      <div class="keys"><kbd>W A S D</kbd> 이동 · <kbd>마우스</kbd> 시점 · <kbd>클릭</kbd> 사용 · <kbd>1</kbd>–<kbd>${this.tools.length}</kbd> 또는 휠로 도구 전환 · <kbd>우클릭</kbd> / <kbd>Q</kbd> 강도 또는 폭약 기폭 · <kbd>E</kbd> 다른 설정 · <kbd>T</kbd> 시간대 · <kbd>R</kbd> 다시 시작 · <kbd>Esc</kbd> 일시정지</div>
      <div class="go"><button id="start">시작</button>${other}</div>
      <div class="credit">물리: Steven Bobyn의 three-avbd (MIT) · 텍스처: Poly Haven (CC0) · Patch를 위해 제작 · 비공식 한글판</div>
    </div>`;
    } else if (LEVEL === 'bridge') {
      card.innerHTML = `<div class="p">
      <h1>Timber<span>fall</span></h1>
      ${level}
      <div class="sub">홀린 벡 다리, 늦은 오후. 마른 개울 위의 돌 아치로, 모든 돌이 서로 맞물려 놓인 실제 조각입니다. 아치 고리가 밀어내는 힘으로 한쪽 둑에서 꼭대기를 지나 반대쪽 둑까지 길을 떠받칩니다.</div>
      <ul>
        <li><b>상판</b>을 개울바닥으로 떨어뜨리세요. <b>${Math.round(BRIDGE_STARS[0] * 100)}%</b>면 별 한 개, <b>${Math.round(BRIDGE_STARS[1] * 100)}%</b>면 두 개, <b>${Math.round(BRIDGE_STARS[2] * 100)}%</b>를 <b>${BRIDGE_CLEAN}발 이하</b>(폭약과 포탄 합계)로 해내면 세 개입니다. 제한 시간은 3분입니다.</li>
        <li>무엇이 떠받치는지 찾으세요. 꼭대기의 <b>쐐기돌</b>이 고리를 잠그고, 아치 발치의 <b>아치 시작돌</b>이 하중을 둑으로 넘깁니다.</li>
        <li>돌은 <b>큰 망치</b>로 부술 수 없습니다. <b>폭약</b>은 붙인 자리의 돌을 부수고, <b>포탄</b>은 맞은 돌을 부숩니다.</li>
      </ul>
      <div class="keys"><kbd>W A S D</kbd> 이동 · <kbd>마우스</kbd> 시점 · <kbd>클릭</kbd> 사용 · <kbd>1</kbd>–<kbd>3</kbd> 또는 휠로 도구 전환 · <kbd>우클릭</kbd> / <kbd>Q</kbd> 폭약 기폭 · <kbd>Space</kbd> 점프 · <kbd>Shift</kbd> 달리기 · <kbd>R</kbd> 다시 시작 · <kbd>Esc</kbd> 일시정지</div>
      <div class="go"><button id="start">작업 시작</button>${other}</div>
      <div class="credit">물리: Steven Bobyn의 three-avbd (MIT) · 텍스처: Poly Haven (CC0) · Patch를 위해 제작 · 비공식 한글판</div>
    </div>`;
    } else card.innerHTML = `<div class="p">
      <h1>Timber<span>fall</span></h1>
      ${level}
      <div class="sub">홀린 방앗간, 늦은 오후. 모든 기둥, 들보, 벽돌, 널빤지, 유리가 서로 용접된 실제 조각입니다. 용접부가 끊어지고, 목재는 처지다 갈라지며, 지지를 잃은 것은 무너져 내립니다.</div>
      <ul>
        <li><b>홀린 방앗간</b>을 무너뜨리세요. <b>50%</b>면 별 한 개, <b>75%</b>와 <b>급수탑</b>이면 두 개, <b>92%</b>면 세 개입니다. 제한 시간 3분, 폭약 5개, 포탄 20발.</li>
        <li>무엇이 떠받치는지 찾으세요. <b>기둥</b>이 바닥과 지붕을 받치고, 급수탑은 <b>강철 다리 네 개</b>로 서 있습니다.</li>
        <li>벽돌과 널빤지는 <b>큰 망치</b>, 기둥과 다리는 <b>폭약</b>, 이리저리 두들길 때는 <b>대포</b>를 쓰세요.</li>
      </ul>
      <div class="keys"><kbd>W A S D</kbd> 이동 · <kbd>마우스</kbd> 시점 · <kbd>클릭</kbd> 사용 · <kbd>1</kbd>–<kbd>3</kbd> 또는 휠로 도구 전환 · <kbd>우클릭</kbd> / <kbd>Q</kbd> 폭약 기폭 · <kbd>Space</kbd> 점프 · <kbd>Shift</kbd> 달리기 · <kbd>R</kbd> 다시 시작 · <kbd>Esc</kbd> 일시정지</div>
      <div class="go"><button id="start">작업 시작</button>${other}</div>
      <div class="credit">물리: Steven Bobyn의 three-avbd (MIT) · 텍스처: Poly Haven (CC0) · Patch를 위해 제작 · 비공식 한글판</div>
    </div>`;
    card.hidden = false;
    (card.querySelector('#start') as HTMLElement).onclick = () => {
      card.hidden = true;
      onStart();
    };
    (card.querySelector('#level') as HTMLElement).onclick = onLevel;
    (card.querySelector('#mode') as HTMLElement).onclick = onMode;
  }

  /** Paused (pointer lock lost mid-job). */
  paused(onResume: () => void, onRestart: () => void, onMode: () => void): void {
    const card = this.el.card;
    card.innerHTML = `<div class="p"><h1>일시정지</h1><div class="sub">${DISASTERS ? '재해 모드.' : '시계가 멈췄습니다.'}</div>
      <div class="go"><button id="resume">작업으로 돌아가기</button><button class="alt" id="restart">다시 시작</button>${DISASTERS ? '<button class="alt" id="mode">점수 도전</button>' : ''}</div>
      <div class="credit">물리: Steven Bobyn의 three-avbd (MIT)</div></div>`;
    card.hidden = false;
    (card.querySelector('#resume') as HTMLElement).onclick = () => {
      card.hidden = true;
      onResume();
    };
    (card.querySelector('#restart') as HTMLElement).onclick = onRestart;
    const mode = card.querySelector<HTMLElement>('#mode');
    if (mode) mode.onclick = onMode;
  }

  /** The results. */
  end(r: Results, onKeep: () => void, onRestart: () => void, onLevel: () => void): void {
    const card = this.el.card;
    const title = r.stars === 3 ? '완전 철거' : r.stars === 2 ? '완파' : r.stars === 1 ? '쓰러뜨림' : '아직 서 있음';
    const stars = `${'<b>★</b>'.repeat(r.stars)}${'★'.repeat(3 - r.stars)}`;
    card.innerHTML = `<div class="p"><h1>${title}</h1><div class="stars">${stars}</div>
      <table>
        <tr><td>${LEVEL === 'bridge' ? '상판' : '방앗간'} 붕괴율</td><td>${Math.round(r.mill * 100)}%</td></tr>
        ${LEVEL === 'bridge' ? `<tr><td>사용한 발수</td><td>${r.charges + r.balls}${r.charges + r.balls <= BRIDGE_CLEAN ? ` (세 번째 별은 ${BRIDGE_CLEAN}발 이하)` : ` (${BRIDGE_CLEAN}발 초과: 세 번째 별 없음)`}</td></tr>` : `<tr><td>급수탑</td><td>${r.tower ? '붕괴' : '서 있음'}</td></tr>`}
        <tr><td>끊어진 용접부</td><td>${r.welds.toLocaleString()}</td></tr>
        <tr><td>사용한 폭약</td><td>${LIMITS.charges}개 중 ${r.charges}개</td></tr>
        <tr><td>발사한 포탄</td><td>${LIMITS.balls}발 중 ${r.balls}발</td></tr>
        <tr><td>시간</td><td>${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')}</td></tr>
      </table>
      <div class="go"><button id="again">다시 도전</button><button class="alt" id="level">${LEVEL_INDEX + 1 < LEVELS.length ? '다음' : '레벨 1'}: ${NEXT_LEVEL.name}</button><button class="alt" id="keep">계속 부수기</button></div>
      <div class="credit">물리: Steven Bobyn의 three-avbd (MIT)</div></div>`;
    card.hidden = false;
    (card.querySelector('#again') as HTMLElement).onclick = onRestart;
    (card.querySelector('#level') as HTMLElement).onclick = onLevel;
    (card.querySelector('#keep') as HTMLElement).onclick = () => {
      card.hidden = true;
      onKeep();
    };
  }

  get cardOpen(): boolean {
    return !this.el.card.hidden;
  }
}
