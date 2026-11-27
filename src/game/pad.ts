// A standard gamepad, read once a frame. In the job: the left stick moves and the right one looks, RT uses the tool (hold
// the sledge to wind up, let go to swing), LT or Y blows the charges, LB and RB change tools, A jumps, B crouches, a
// left-stick click runs, Start pauses. On the title, pause and results cards the D-pad or left stick moves a ring
// between the buttons, A presses the lit one, B goes back to work and Start does too (or starts, on the title).
// The words on screen follow the device in use, with the pad's own button names.
export type PadKind = 'xbox' | 'ps' | 'generic';
const NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS'];
const LABELS: Record<PadKind, string[]> = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS'],
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3'],
  generic: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS'],
};
const kindOf = (id: string): PadKind => (/045e|xbox|xinput/i.test(id) ? 'xbox' : /054c|playstation|dualshock|dualsense/i.test(id) ? 'ps' : 'generic');

export class Pad {
  kind: PadKind = 'generic';
  /** a pad, not the keyboard or mouse, was the last thing used */
  used = false;
  move = { forward: 0, right: 0 };
  look = { x: 0, y: 0 };
  jump = false;
  crouch = false;
  sprint = false;
  use = false;
  usePressed = false;
  useReleased = false;
  detonate = false;
  /** X: the tool's other setting; Back: the time of day */
  alt = false;
  time = false;
  /** -1 or 1: the previous or next tool */
  tool = 0;
  pause = false;
  private prev: boolean[] = [];
  private id = '';
  /** buttons a card used: ignored until let go, so the A that starts doesn't also jump */
  private swallowed = new Set<number>();
  private at = -1;
  private dir = '';
  private repeatAt = 0;

  constructor() {
    addEventListener('keydown', () => (this.used = false));
    addEventListener('mousedown', () => (this.used = false));
  }

  label(b: string): string {
    const i = NAMES.indexOf(b);
    return i < 0 ? b : LABELS[this.kind][i];
  }
  /** Fills {A}, {RT}, {Start}... with the pad's own names. */
  text(s: string): string {
    return s.replace(/\{(\w+)\}/g, (_m, b: string) => this.label(b));
  }

  /** Reads the pad for this frame. `card` is the open title, pause or results card, if any: the pad drives its buttons. */
  poll(card: HTMLElement | null, now: number): void {
    this.move.forward = this.move.right = this.look.x = this.look.y = this.tool = 0;
    this.jump = this.crouch = this.sprint = this.use = this.usePressed = this.useReleased = this.detonate = this.pause = this.alt = this.time = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let g: Gamepad | null = null;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      if (p.mapping === 'standard') {
        g = p;
        break;
      }
      g ??= p;
    }
    if (!g) return;
    if (g.id !== this.id) {
      this.id = g.id;
      this.kind = kindOf(g.id);
    }
    for (const i of this.swallowed) if (!g.buttons[i]?.pressed) this.swallowed.delete(i);
    const prev = this.prev;
    const down = g.buttons.map((x, i) => (x.pressed || x.value > 0.35) && !this.swallowed.has(i));
    this.prev = down;
    const b = (i: number) => !!down[i];
    const bp = (i: number) => b(i) && !prev[i];
    const ax = (i: number) => g.axes[i] ?? 0;
    // a resting stick that drifts a little doesn't take the words from the keyboard
    if (g.buttons.some((x) => x.pressed) || Math.hypot(ax(0), ax(1)) > 0.5 || Math.hypot(ax(2), ax(3)) > 0.5) this.used = true;
    if (card) {
      this.drive(card, b, bp, ax, now);
      return;
    }
    this.at = -1;
    const dz = (x: number, y: number, d: number) => {
      const m = Math.hypot(x, y);
      if (m < d) return [0, 0];
      const s = Math.min(1, (m - d) / (1 - d)) / m;
      return [x * s, y * s];
    };
    const [lx, ly] = dz(ax(0), ax(1), 0.18);
    const [rx, ry] = dz(ax(2), ax(3), 0.15);
    this.move.forward = -ly;
    this.move.right = lx;
    // pixels of mouse-equivalent motion: fine near the centre, about 2.7 rad/s at the edge
    this.look.x = Math.sign(rx) * rx * rx * 21;
    this.look.y = Math.sign(ry) * ry * ry * 15;
    this.jump = b(0);
    this.crouch = b(1);
    this.sprint = b(10);
    this.use = b(7);
    this.usePressed = bp(7);
    this.useReleased = !b(7) && !!prev[7];
    this.detonate = bp(6) || bp(3);
    this.alt = bp(2);
    this.time = bp(8);
    this.tool = bp(4) ? -1 : bp(5) ? 1 : 0;
    this.pause = bp(9);
  }

  /** The D-pad or left stick moves the ring, A presses, B and Start go back to work (Start starts the job too). */
  private drive(card: HTMLElement, b: (i: number) => boolean, bp: (i: number) => boolean, ax: (i: number) => number, now: number): void {
    const buttons = [...card.querySelectorAll<HTMLButtonElement>('button')];
    for (const el of buttons) el.classList.remove('padfocus');
    if (!buttons.length || !this.used) return;
    if (this.at < 0 || this.at >= buttons.length) this.at = 0;
    const lx = ax(0);
    const ly = ax(1);
    const dir = b(14) || b(12) || lx < -0.5 || ly < -0.5 ? 'prev' : b(15) || b(13) || lx > 0.5 || ly > 0.5 ? 'next' : '';
    let step = 0;
    if (dir !== this.dir) {
      this.dir = dir;
      step = dir === 'prev' ? -1 : dir === 'next' ? 1 : 0;
      this.repeatAt = now + 350;
    } else if (dir && now >= this.repeatAt) {
      step = dir === 'prev' ? -1 : 1;
      this.repeatAt = now + 120;
    }
    this.at = (this.at + step + buttons.length) % buttons.length;
    buttons[this.at].classList.add('padfocus');
    const back = card.querySelector<HTMLButtonElement>('#resume, #start');
    let press: HTMLButtonElement | null = null;
    if (bp(0)) press = buttons[this.at];
    else if ((bp(1) || bp(9)) && back) press = back;
    if (press) {
      this.at = -1;
      press.click();
      this.swallow();
    }
  }

  /** Ignore the pad buttons held now until they're let go. */
  swallow(): void {
    const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((p) => p?.id === this.id);
    g?.buttons.forEach((x, i) => {
      if (x.pressed || x.value > 0.35) this.swallowed.add(i);
    });
    this.prev = this.prev.map(() => true);
  }
}
