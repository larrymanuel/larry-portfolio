(() => {
  const canvas = document.getElementById('ambient-background');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarsePointer = window.matchMedia('(pointer: coarse)');
  const colors = ['56,189,248', '37,99,235', '96,165,250'];
  const pointer = { x: -2000, y: -2000, targetX: -2000, targetY: -2000, active: false, influence: 0, lastRipple: 0, lastRippleX: null, lastRippleY: null };
  const trailPointer = { x: null, y: null };
  let activeTouchId = null;
  const ripples = [];
  const trail = [];
  let width = 0;
  let height = 0;
  let ratio = 1;
  let particles = [];
  let frame = 0;
  let lastFrame = 0;
  let running = false;
  let seed = 91827;

  const random = () => {
    seed = seed * 16807 % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    ratio = Math.min(window.devicePixelRatio || 1, coarsePointer.matches ? 1 : 1.35);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const density = coarsePointer.matches ? 15500 : 10500;
    const limit = coarsePointer.matches ? 38 : 105;
    const count = Math.min(limit, Math.max(coarsePointer.matches ? 22 : 42, Math.round(width * height / density)));
    particles = Array.from({ length: count }, () => ({
      x: random() * width, y: random() * height,
      vx: (random() - .5) * .23, vy: (random() - .5) * .23,
      radius: 1.1 + random() * 1.2,
      color: colors[Math.floor(random() * colors.length)],
      phase: random() * Math.PI * 2
    }));
    draw(0, true);
  };

  const waveOffset = (x, y, time) => {
    let dx = Math.sin(y * .009 + time * .00038) * 10 + Math.sin((x + y) * .004 - time * .00024) * 7;
    let dy = Math.cos(x * .008 - time * .00032) * 9 + Math.sin((x - y) * .0038 + time * .00027) * 6;
    for (const ripple of ripples) {
      const age = time - ripple.time;
      if (age < 0 || age > 1500) continue;
      const distance = Math.hypot(x - ripple.x, y - ripple.y);
      const band = Math.abs(distance - age * .22);
      if (band < 85) {
        const force = (1 - band / 85) * (1 - age / 1500) * 7;
        const angle = Math.atan2(y - ripple.y, x - ripple.x);
        dx += Math.cos(angle) * force;
        dy += Math.sin(angle) * force;
      }
    }
    if (pointer.influence > .01) {
      const px = x - pointer.x;
      const py = y - pointer.y;
      const distance = Math.hypot(px, py);
      if (distance < 210 && distance > 0) {
        const bend = (1 - distance / 210) * 11 * pointer.influence;
        dx += px / distance * bend;
        dy += py / distance * bend;
      }
    }
    return { x: x + dx, y: y + dy };
  };

  const drawMesh = (time, staticFrame) => {
    const spacing = coarsePointer.matches ? 92 : 72;
    const step = coarsePointer.matches ? 24 : 19;
    const t = staticFrame ? 0 : time;
    ctx.lineWidth = .7;
    for (let row = -1; row * spacing <= height + spacing; row++) {
      ctx.beginPath();
      for (let x = -spacing; x <= width + spacing; x += step) {
        const point = waveOffset(x, row * spacing, t);
        if (x === -spacing) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
      }
      ctx.strokeStyle = 'rgba(56,189,248,0.13)';
      ctx.stroke();
    }
    for (let column = -1; column * spacing <= width + spacing; column++) {
      ctx.beginPath();
      for (let y = -spacing; y <= height + spacing; y += step) {
        const point = waveOffset(column * spacing, y, t);
        if (y === -spacing) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
      }
      ctx.strokeStyle = 'rgba(37,99,235,0.115)';
      ctx.stroke();
    }
  };

  const draw = (time, staticFrame = false) => {
    ctx.clearRect(0, 0, width, height);
    const t = staticFrame ? 0 : time;
    drawMesh(t, staticFrame);
    const wash = ctx.createLinearGradient(0, 0, width, height);
    const drift = staticFrame ? 0 : Math.sin(t * .00018) * .025;
    wash.addColorStop(0, `rgba(37,99,235,${.018 + drift})`);
    wash.addColorStop(.52, 'rgba(5,9,26,0)');
    wash.addColorStop(1, 'rgba(56,189,248,0.018)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);

    if (pointer.influence > .01) {
      const glow = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 230);
      glow.addColorStop(0, `rgba(56,189,248,${.11 * pointer.influence})`);
      glow.addColorStop(.42, `rgba(37,99,235,${.055 * pointer.influence})`);
      glow.addColorStop(1, 'rgba(37,99,235,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    }

    for (const ripple of ripples) {
      const age = t - ripple.time;
      if (staticFrame || age < 0 || age > 1500) continue;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, age * .22, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(56,189,248,${(1 - age / 1500) * .17})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const points = [];
    for (const p of particles) {
      if (!staticFrame) {
        p.phase += .009;
        p.x += p.vx + Math.cos(p.phase + t * .00025) * .18;
        p.y += p.vy + Math.sin(p.phase + t * .00022) * .16;
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;
        if (p.y < -12) p.y = height + 12;
        if (p.y > height + 12) p.y = -12;
        if (pointer.influence > .01) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 155 && distance > 0) {
            const force = (1 - distance / 155) * .7 * pointer.influence;
            p.x += dx / distance * force;
            p.y += dy / distance * force;
          }
        }
      }
      const point = waveOffset(p.x, p.y, t);
      points.push({ p, x: point.x, y: point.y });
    }

    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      for (let j = i + 1; j < points.length; j++) {
        const b = points[j];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (distance > 158) continue;
        const nearCursor = pointer.influence > .01 && Math.hypot((a.x + b.x) / 2 - pointer.x, (a.y + b.y) / 2 - pointer.y) < 225;
        const opacity = (1 - distance / 158) * (nearCursor ? .23 + .15 * pointer.influence : .23);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(96,165,250,${opacity})`;
        ctx.lineWidth = nearCursor ? .7 + .25 * pointer.influence : .7;
        ctx.stroke();
      }
    }
    for (const { p, x, y } of points) {
      const nearCursor = pointer.influence > .01 && Math.hypot(x - pointer.x, y - pointer.y) < 210;
      ctx.beginPath(); ctx.arc(x, y, p.radius + (nearCursor ? .55 * pointer.influence : 0), 0, Math.PI * 2);
      const alpha = nearCursor ? .68 + .22 * pointer.influence : .68;
      ctx.fillStyle = `rgba(${p.color},${alpha + (staticFrame ? 0 : Math.sin(p.phase + t * .001) * .075)})`;
      ctx.fill();
    }

    if (!staticFrame) {
      const maxTrail = coarsePointer.matches ? 42 : 130;
      for (let i = trail.length - 1; i >= 0; i--) {
        const p = trail[i];
        p.life -= 33;
        p.phase += .08;
        p.x += p.vx;
        p.y += p.vy + Math.sin(p.phase) * .18;
        p.vx *= .986; p.vy *= .986;
        if (p.life <= 0) trail.splice(i, 1);
      }
      if (trail.length > maxTrail) trail.splice(0, trail.length - maxTrail);
      for (const p of trail) {
        const fade = Math.min(1, p.life / 220) * Math.min(1, p.life / p.maxLife * 2);
        const pulse = p.bright ? .2 + Math.sin(p.phase) * .08 : 0;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 2.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.color},${fade * (p.bright ? .17 : .11)})`; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size + pulse, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.color},${fade * (p.bright ? .95 : .7)})`; ctx.fill();
      }
    }
  };

  const animate = (time) => {
    if (!running) return;
    frame = requestAnimationFrame(animate);
    if (time - lastFrame < 33) return;
    lastFrame = time;
    pointer.influence += ((pointer.active ? 1 : 0) - pointer.influence) * .12;
    pointer.x += (pointer.targetX - pointer.x) * .09;
    pointer.y += (pointer.targetY - pointer.y) * .09;
    while (ripples.length && time - ripples[0].time > 1500) ripples.shift();
    draw(time);
  };
  const start = () => {
    if (running || reducedMotion.matches || document.hidden) return;
    running = true; lastFrame = 0; frame = requestAnimationFrame(animate);
  };
  const stop = () => {
    running = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };
  const updateMotion = () => {
    stop(); trail.length = 0; pointer.active = false; pointer.influence = 0; activeTouchId = null; trailPointer.x = null; trailPointer.y = null; draw(0, true);
    if (!reducedMotion.matches) start();
  };

  const movePointer = (x, y, smooth = false) => {
    if (!pointer.active) {
      pointer.x = pointer.targetX = x; pointer.y = pointer.targetY = y;
      pointer.lastRippleX = x; pointer.lastRippleY = y;
      trailPointer.x = x; trailPointer.y = y;
    }
    pointer.targetX = x; pointer.targetY = y; pointer.active = true;
    if (!smooth) pointer.influence = 1;
    const dx = x - trailPointer.x; const dy = y - trailPointer.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 3) {
      const steps = Math.min(18, Math.max(1, Math.floor(distance / 12)));
      for (let i = 1; i <= steps; i++) {
        const progress = i / steps;
        const angle = Math.atan2(dy, dx) + (random() - .5) * 2.5;
        const speed = .25 + random() * 1.05;
        const bright = random() > .84;
        trail.push({
          x: trailPointer.x + dx * progress + (random() - .5) * 5,
          y: trailPointer.y + dy * progress + (random() - .5) * 5,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          size: bright ? 1.8 + random() * 1.2 : .9 + random() * 1.2,
          color: colors[Math.floor(random() * colors.length)], bright,
          life: 650 + random() * 550, maxLife: 1200, phase: random() * Math.PI * 2
        });
      }
      trailPointer.x = x; trailPointer.y = y;
    }
    const now = performance.now();
    const rippleTravel = pointer.lastRippleX == null ? distance : Math.hypot(x - pointer.lastRippleX, y - pointer.lastRippleY);
    if (rippleTravel > 28 && now - pointer.lastRipple > 95) {
      ripples.push({ x, y, time: now });
      pointer.lastRipple = now; pointer.lastRippleX = x; pointer.lastRippleY = y;
    }
    const trailLimit = coarsePointer.matches ? 42 : 130;
    if (trail.length > trailLimit) trail.splice(0, trail.length - trailLimit);
  };

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || coarsePointer.matches || reducedMotion.matches) return;
    movePointer(event.clientX, event.clientY);
  }, { passive: true });
  window.addEventListener('pointerleave', () => {
    if (activeTouchId !== null) return;
    pointer.active = false; trailPointer.x = null; trailPointer.y = null;
  }, { passive: true });
  window.addEventListener('touchstart', (event) => {
    if (reducedMotion.matches || activeTouchId !== null || !event.changedTouches.length) return;
    const touch = event.changedTouches[0];
    activeTouchId = touch.identifier;
    movePointer(touch.clientX, touch.clientY, true);
  }, { passive: true });
  window.addEventListener('touchmove', (event) => {
    if (reducedMotion.matches || activeTouchId === null) return;
    const touch = Array.from(event.touches).find((item) => item.identifier === activeTouchId);
    if (touch) movePointer(touch.clientX, touch.clientY, true);
  }, { passive: true });
  const releaseTouch = (event) => {
    if (activeTouchId === null) return;
    const ended = Array.from(event.changedTouches).some((touch) => touch.identifier === activeTouchId);
    if (!ended) return;
    activeTouchId = null;
    pointer.active = false;
    trailPointer.x = null; trailPointer.y = null;
  };
  window.addEventListener('touchend', releaseTouch, { passive: true });
  window.addEventListener('touchcancel', releaseTouch, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', updateMotion);
  if (coarsePointer.addEventListener) coarsePointer.addEventListener('change', resize);
  resize();
  if (!reducedMotion.matches) start();
})();

(() => {
  const toggle = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('.primary-navigation');
  if (!toggle || !navigation) return;
  const closeMenu = () => {
    navigation.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open navigation');
  };
  toggle.addEventListener('click', () => {
    const isOpen = toggle.getAttribute('aria-expanded') === 'true';
    navigation.classList.toggle('is-open', !isOpen);
    toggle.setAttribute('aria-expanded', String(!isOpen));
    toggle.setAttribute('aria-label', isOpen ? 'Open navigation' : 'Close navigation');
  });
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (!link) return;
    if (link.getAttribute('aria-disabled') === 'true') { event.preventDefault(); return; }
    if (navigation.contains(link)) closeMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu();
  });
})();





(() => {
  const button = document.querySelector(".scroll-to-top");
  if (!button) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const threshold = 320;
  let updateQueued = false;
  const updateVisibility = () => {
    if (updateQueued) return;
    updateQueued = true;
    window.requestAnimationFrame(() => {
      updateQueued = false;
      button.hidden = window.scrollY <= threshold;
    });
  };
  window.addEventListener("scroll", updateVisibility, { passive: true });
  window.addEventListener("resize", updateVisibility, { passive: true });
  button.addEventListener("click", () => {
    if (reducedMotion.matches) window.scrollTo(0, 0);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  });
  updateVisibility();
})();
