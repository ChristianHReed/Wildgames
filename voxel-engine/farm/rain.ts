/**
 * Rain on the screen: thin streaks falling on a plain 2D canvas over the 3D view (cheap on a phone: a few hundred
 * lines at the page's own pixel size, nothing at all when it is dry), slanted by the wind and swept sideways as the
 * view turns. A lightning flash (sky.flash) whitens the whole view for a moment and fades.
 */
type SkyLike = { rain: number; wind: number; flash: number };

export class Rain {
  private cv: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private drops: { x: number; y: number; l: number; v: number }[] = [];
  private yaw = 0;
  private shown = false;

  draw(dt: number, sky: SkyLike, yaw: number) {
    const k = sky.rain, fl = sky.flash;
    sky.flash = Math.max(0, fl - dt * 2.5);
    if (k < 0.02 && fl <= 0) {
      if (this.shown) { this.g!.clearRect(0, 0, this.cv!.width, this.cv!.height); this.shown = false; }
      this.yaw = yaw; return;
    }
    if (!this.cv) {
      const c = document.createElement("canvas");
      c.id = "rain";
      c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4";
      document.body.appendChild(c);
      this.cv = c; this.g = c.getContext("2d");
    }
    const c = this.cv, g = this.g!, W = innerWidth, H = innerHeight;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    this.shown = true;
    let dy = yaw - this.yaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2; this.yaw = yaw;
    const want = Math.round(260 * k * Math.min(1.4, (W * H) / 500000 + 0.4));
    while (this.drops.length < want) this.drops.push({ x: Math.random() * W, y: Math.random() * H, l: 10 + Math.random() * 16, v: 700 + Math.random() * 500 });
    this.drops.length = Math.min(this.drops.length, want);
    const slant = 0.12 + 0.12 * sky.wind;
    g.clearRect(0, 0, W, H);
    g.strokeStyle = `rgba(205,220,235,${0.28 + 0.2 * k})`; g.lineWidth = 1.1;
    g.beginPath();
    for (const d of this.drops) {
      d.y += d.v * dt; d.x += d.v * dt * slant + dy * W * 0.9;
      if (d.y > H) { d.y = -d.l; d.x = Math.random() * W; }
      if (d.x > W + 20) d.x -= W + 40; else if (d.x < -20) d.x += W + 40;
      g.moveTo(d.x, d.y); g.lineTo(d.x - d.l * slant, d.y - d.l);
    }
    g.stroke();
    if (fl > 0) { g.fillStyle = `rgba(235,240,255,${Math.min(0.7, fl * 0.7)})`; g.fillRect(0, 0, W, H); }
  }
}
