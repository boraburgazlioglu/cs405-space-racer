const $ = id => document.getElementById(id);

const SCREENS = ['start', 'pause', 'over', 'win'];

export class Hud {
  constructor() {
    this.lives = $('lives');
    this.score = $('score');
    this.dist = $('dist');
    this.speed = $('speed');
    this.time = $('time');
    this.mode = $('mode');
    this.popup = $('popup');
    this.popupTime = 0;
  }

  showScreen(name) {
    for (const s of SCREENS) $('screen-' + s).classList.toggle('on', s === name);
  }

  setFinal(id, score, time) {
    $(id).textContent = `Score: ${score} · Time: ${time.toFixed(1)} s`;
  }

  message(text) {
    this.popup.textContent = text;
    this.popup.classList.add('on');
    this.popupTime = 1.2;
  }

  update(dt, g, distance, label) {
    this.lives.textContent = '♥ '.repeat(g.lives) + '♡ '.repeat(3 - g.lives);
    this.score.textContent = `Score ${g.score}`;
    this.dist.textContent = `Planet ${Math.max(0, distance).toFixed(0)} m`;
    this.speed.textContent = `Speed ${g.speed.toFixed(0)} m/s`;
    this.time.textContent = `Time ${g.time.toFixed(1)} s`;
    this.mode.textContent = label;
    this.mode.style.display = label ? 'block' : 'none';
    if (this.popupTime > 0) {
      this.popupTime -= dt;
      if (this.popupTime <= 0) this.popup.classList.remove('on');
    }
  }
}
