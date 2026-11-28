"use client";

import { useEffect, useRef, useState } from "react";

/*
  A playable penalty, drawn on a canvas with a hand-rolled perspective camera.
  World units are metres: x right, y up, z away from the camera. The ball sits
  on the spot at the origin and the goal line is 11 m away.
*/
const GOAL_Z = 11;
const HALF_W = 3.66;
const BAR_H = 2.44;
const NET_Z = 13;
const NET_TOP = 2.05;
const BALL_R = 0.11;
const KEEPER_Z = 10.6;

type Phase = "idle" | "flight" | "after" | "return";
type Result = "idle" | "goal" | "save";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeOut = (t: number) => 1 - (1 - t) ** 3;

// Icosahedron corners: where the dark panels of the ball sit.
const PHI = (1 + Math.sqrt(5)) / 2;
const PANELS = [
  [0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI],
  [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0],
  [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1],
].map(([x, y, z]) => {
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
});

// Keeper joints relative to the hip (u right, v up), standing ready vs. at full stretch.
const READY = {
  neck: [0, 0.55], head: [0, 0.76],
  shL: [-0.21, 0.5], shR: [0.21, 0.5], elL: [-0.42, 0.3], elR: [0.42, 0.3], haL: [-0.58, 0.42], haR: [0.58, 0.42],
  hipL: [-0.11, 0], hipR: [0.11, 0], knL: [-0.24, -0.42], knR: [0.24, -0.42], ftL: [-0.3, -0.88], ftR: [0.3, -0.88],
};
const STRETCH = {
  neck: [0, 0.55], head: [0.02, 0.76],
  shL: [-0.19, 0.52], shR: [0.19, 0.52], elL: [-0.17, 0.9], elR: [0.2, 0.88], haL: [-0.08, 1.26], haR: [0.12, 1.22],
  hipL: [-0.1, 0], hipR: [0.1, 0], knL: [-0.2, -0.44], knR: [0.14, -0.46], ftL: [-0.38, -0.82], ftR: [0.16, -0.92],
};
type Joint = keyof typeof READY;

const randomHeight = () => 0.4 + Math.random() * 1.6;

export function PenaltyGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shootRef = useRef<(x: number, y: number) => void>(() => {});
  const [tally, setTally] = useState({ goals: 0, saves: 0 });
  const [result, setResult] = useState<Result>("idle");

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = rect.width;
      H = rect.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    let repaint = () => {};
    const resizer = new ResizeObserver(() => {
      resize();
      repaint();
    });
    resizer.observe(canvas);

    // --- camera
    const cam = { x: 0, y: 1.5, z: -4.5, wantX: 0, wantY: 1.5 };
    const proj = (x: number, y: number, z: number) => {
      const k = (W * 1.3) / (z - cam.z);
      return { x: W / 2 + (x - cam.x) * k, y: H * 0.36 - (y - cam.y) * k, k };
    };
    const toGoalPlane = (sx: number, sy: number) => {
      const k = (W * 1.3) / (GOAL_Z - cam.z);
      return {
        x: clamp(cam.x + (sx - W / 2) / k, -HALF_W + 0.25, HALF_W - 0.25),
        y: clamp(cam.y + (H * 0.36 - sy) / k, 0.2, BAR_H - 0.22),
      };
    };

    // --- scene state
    let phase: Phase = "idle";
    let clock = 0;
    let phaseT = 0;
    const ball = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, spinA: 0, spinB: 0.6 };
    const trail: { x: number; y: number; z: number }[] = [];
    let target = { x: 0, y: 1, swerve: 0 };
    let keeperTarget = { x: 0, y: 1 };
    let willSave = false;
    let dive = 0; // 0 ready, 1 full stretch
    let netHit: { x: number; y: number; at: number } | null = null;
    let shake = 0;
    let flash = 0;
    let aim: { x: number; y: number } | null = null;

    const crowd = Array.from({ length: 300 }, () => ({
      x: -34 + Math.random() * 68,
      y: 2.6 + Math.random() * 9,
      z: 22 + Math.random() * 7,
      glow: 0.12 + Math.random() * 0.3,
      phase: Math.random() * 6.28,
    }));

    const shoot = (x: number, y: number) => {
      if (phase !== "idle") return;
      target = { x, y, swerve: (Math.random() - 0.5) * 0.9 };
      // The keeper reads the shot a bit under half the time; otherwise he guesses.
      const reads = Math.random() < 0.42;
      keeperTarget = reads
        ? { x: x * 0.97, y }
        : { x: clamp((Math.random() - 0.5) * 6.4, -3.1, 3.1), y: randomHeight() };
      willSave = Math.hypot(keeperTarget.x - x, keeperTarget.y - y) < 0.8;
      phase = "flight";
      phaseT = 0;
      trail.length = 0;
      aim = null;
    };
    shootRef.current = shoot;

    const settle = () => {
      if (willSave) {
        ball.vx = Math.sign(target.x || 1) * (2 + Math.random() * 2.5);
        ball.vy = 2 + Math.random() * 2;
        ball.vz = -4.5;
        setTally((t) => ({ ...t, saves: t.saves + 1 }));
        setResult("save");
        shake = 0.5;
      } else {
        ball.vx = (target.x / 0.5) * 0.25;
        ball.vy = 0.5;
        ball.vz = 11;
        setTally((t) => ({ ...t, goals: t.goals + 1 }));
        setResult("goal");
        shake = 1;
        flash = 1;
      }
      phase = "after";
      phaseT = 0;
    };

    const update = (dt: number) => {
      clock += dt;
      phaseT += dt;
      cam.x += (cam.wantX - cam.x) * 0.07;
      cam.y += (cam.wantY - cam.y) * 0.07;
      const push = phase === "flight" || phase === "after" ? -3.7 : -4.5;
      cam.z += (push - cam.z) * 0.06;
      shake = Math.max(0, shake - dt * 2.2);
      flash = Math.max(0, flash - dt * 0.8);

      if (phase === "flight") {
        const t = Math.min(1, phaseT / (calm ? 0.2 : 0.5));
        ball.x = lerp(0, target.x, t) + target.swerve * Math.sin(Math.PI * t);
        ball.y = lerp(BALL_R, target.y, t) + 0.3 * Math.sin(Math.PI * t) * (1 - target.y / BAR_H);
        ball.z = lerp(0, willSave ? KEEPER_Z - 0.3 : GOAL_Z, t);
        ball.spinA += dt * 22;
        ball.spinB += dt * 3 * Math.sign(target.swerve || 1);
        trail.push({ x: ball.x, y: ball.y, z: ball.z });
        if (trail.length > 7) trail.shift();
        dive = easeOut(clamp((phaseT - 0.1) / 0.4, 0, 1));
        if (t >= 1) settle();
      } else if (phase === "after") {
        ball.vy -= 9.8 * dt;
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        ball.z += ball.vz * dt;
        ball.spinA += dt * Math.hypot(ball.vx, ball.vz) * 3;
        if (!willSave && ball.z > NET_Z - 0.3 && ball.vz > 0) {
          netHit = { x: ball.x, y: ball.y, at: clock };
          ball.z = NET_Z - 0.3;
          ball.vz *= -0.06;
          ball.vx *= 0.25;
        }
        if (ball.y < BALL_R) {
          ball.y = BALL_R;
          ball.vy = Math.abs(ball.vy) * 0.38;
          ball.vx *= 0.8;
          ball.vz *= 0.8;
        }
        if (trail.length) trail.shift();
        if (phaseT > 1.7) {
          phase = "return";
          phaseT = 0;
          setResult("idle");
        }
      } else if (phase === "return") {
        const t = easeOut(Math.min(1, phaseT / 0.45));
        ball.x = lerp(ball.x, 0, t);
        ball.y = lerp(ball.y, BALL_R, t);
        ball.z = lerp(ball.z, 0, t);
        dive = Math.max(0, dive - dt * 2.6);
        if (phaseT > 0.5) {
          Object.assign(ball, { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0 });
          dive = 0;
          phase = "idle";
        }
      }
    };

    // --- drawing helpers
    const line = (a: number[], b: number[], width: number, color: string) => {
      const p = proj(a[0], a[1], a[2]);
      const q = proj(b[0], b[1], b[2]);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, (width * (p.k + q.k)) / 2);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    };
    const quad = (pts: number[][], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      pts.forEach((p, i) => {
        const s = proj(p[0], p[1], p[2]);
        if (i === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      });
      ctx.closePath();
      ctx.fill();
    };

    const drawStadium = () => {
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.5);
      sky.addColorStop(0, "#020403");
      sky.addColorStop(1, "#0a1711");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // the crowd: points of light that twinkle, and flash when a goal goes in
      for (const c of crowd) {
        const p = proj(c.x, c.y, c.z);
        const twinkle = 0.6 + 0.4 * Math.sin(clock * 1.7 + c.phase);
        const burst = flash > 0 && Math.sin(clock * 31 + c.phase * 9) > 0.86 ? flash : 0;
        ctx.fillStyle = `rgba(232, 238, 230, ${Math.min(1, c.glow * twinkle + burst)})`;
        const size = Math.max(1, 0.16 * p.k) * (burst ? 2.2 : 1);
        ctx.fillRect(p.x, p.y, size, size);
      }

      // floodlights
      for (const side of [-1, 1]) {
        const p = proj(side * 13, 8.6, 26);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, W * 0.42);
        glow.addColorStop(0, "rgba(236, 244, 238, 0.5)");
        glow.addColorStop(0.12, "rgba(210, 228, 216, 0.16)");
        glow.addColorStop(1, "rgba(210, 228, 216, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffffff";
        for (let i = 0; i < 6; i++) {
          const q = proj(side * 13 + ((i % 3) - 1) * 0.8, 8.6 + Math.floor(i / 3) * 0.7, 26);
          ctx.fillRect(q.x - 1.5, q.y - 1.5, 3, 3);
        }
      }

      // hoardings behind the goal
      quad([[-30, 0, 17], [30, 0, 17], [30, 1, 17], [-30, 1, 17]], "#070b09");
      for (let x = -28; x < 28; x += 7) {
        quad([[x + 0.6, 0.3, 16.99], [x + 5, 0.3, 16.99], [x + 5, 0.72, 16.99], [x + 0.6, 0.72, 16.99]], "rgba(240, 244, 238, 0.1)");
      }
    };

    const drawPitch = () => {
      const near = cam.z + 0.7;
      for (let z = -5.5, i = 0; z < 17; z += 5.5, i++) {
        const z0 = Math.max(z, near);
        const z1 = Math.min(z + 5.5, 17);
        if (z1 <= z0) continue;
        quad([[-45, 0, z0], [45, 0, z0], [45, 0, z1], [-45, 0, z1]], i % 2 ? "#124a2e" : "#0f4027");
      }
      // pool of floodlight on the goalmouth, falling off into the dark
      const centre = proj(0, 0, 7);
      const pool = ctx.createRadialGradient(centre.x, centre.y, W * 0.05, centre.x, centre.y, W * 0.8);
      pool.addColorStop(0, "rgba(255, 255, 255, 0.09)");
      pool.addColorStop(0.45, "rgba(0, 0, 0, 0.1)");
      pool.addColorStop(1, "rgba(0, 0, 0, 0.7)");
      ctx.fillStyle = pool;
      ctx.fillRect(0, proj(0, 0, 17).y, W, H);

      const chalk = "rgba(240, 244, 238, 0.82)";
      line([-45, 0, GOAL_Z], [45, 0, GOAL_Z], 0.12, chalk);
      line([-9.16, 0, 5.5], [9.16, 0, 5.5], 0.09, chalk);
      line([-9.16, 0, 5.5], [-9.16, 0, GOAL_Z], 0.09, chalk);
      line([9.16, 0, 5.5], [9.16, 0, GOAL_Z], 0.09, chalk);
      const spot = proj(0, 0, 0);
      ctx.fillStyle = chalk;
      ctx.beginPath();
      ctx.ellipse(spot.x, spot.y, 0.13 * spot.k, 0.045 * spot.k, 0, 0, 6.29);
      ctx.fill();
    };

    const bulge = (x: number, y: number) => {
      if (!netHit) return 0;
      const age = clock - netHit.at;
      if (age > 2.2) return 0;
      const near = Math.exp(-((x - netHit.x) ** 2 + (y - netHit.y) ** 2) / 1.6);
      return 0.75 * near * Math.exp(-2.6 * age) * (0.55 + 0.45 * Math.cos(15 * age));
    };

    const drawNet = () => {
      ctx.strokeStyle = "rgba(235, 240, 233, 0.24)";
      ctx.lineWidth = 1;
      const cols = 20;
      const rows = 8;
      const back = (i: number, j: number) => {
        const x = lerp(-HALF_W, HALF_W, i / cols);
        const y = lerp(0, NET_TOP, j / rows);
        return proj(x, y, NET_Z + bulge(x, y));
      };
      ctx.beginPath();
      for (let i = 0; i <= cols; i++) {
        for (let j = 0; j <= rows; j++) {
          const p = back(i, j);
          if (j === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        // roof strand from the crossbar to the back of the net
        const bar = proj(lerp(-HALF_W, HALF_W, i / cols), BAR_H, GOAL_Z);
        const top = back(i, rows);
        ctx.moveTo(bar.x, bar.y);
        ctx.lineTo(top.x, top.y);
      }
      for (let j = 0; j <= rows; j++) {
        for (let i = 0; i <= cols; i++) {
          const p = back(i, j);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        // side strands from each post
        for (const side of [-1, 1]) {
          const post = proj(side * HALF_W, lerp(0, BAR_H, j / rows), GOAL_Z);
          const rear = back(side < 0 ? 0 : cols, j);
          ctx.moveTo(post.x, post.y);
          ctx.lineTo(rear.x, rear.y);
        }
      }
      ctx.stroke();
    };

    const drawFrame = () => {
      ctx.lineCap = "round";
      for (const [color, shift] of [["rgba(0, 0, 0, 0.45)", 0.05], ["#f4f6f1", 0]] as const) {
        line([-HALF_W + shift, 0, GOAL_Z], [-HALF_W + shift, BAR_H, GOAL_Z], 0.12, color);
        line([HALF_W + shift, 0, GOAL_Z], [HALF_W + shift, BAR_H, GOAL_Z], 0.12, color);
        line([-HALF_W, BAR_H - shift, GOAL_Z], [HALF_W, BAR_H - shift, GOAL_Z], 0.12, color);
      }
    };

    const drawKeeper = () => {
      const sway = calm ? 0 : Math.sin(clock * 1.4) * 0.22;
      const lean = clamp(keeperTarget.x / 3, -1, 1) * 1.36 * dive;
      const reach = 1.24;
      const endX = keeperTarget.x - reach * Math.sin(lean || 0);
      const endY = Math.max(0.32, keeperTarget.y - reach * Math.cos(lean || 0));
      const hipX = lerp(sway, endX, dive);
      const hop = phase === "flight" ? Math.sin(Math.PI * dive) * 0.22 : 0;
      const hipY = lerp(0.9 + (calm ? 0 : Math.sin(clock * 2.8) * 0.02), endY, dive) + hop;
      const cos = Math.cos(lean);
      const sin = Math.sin(lean);
      const at = (name: Joint) => {
        const u = lerp(READY[name][0], STRETCH[name][0], dive);
        const v = lerp(READY[name][1], STRETCH[name][1], dive);
        return proj(hipX + u * cos + v * sin, hipY - u * sin + v * cos, KEEPER_Z);
      };
      const k = proj(0, 0, KEEPER_Z).k;

      const ground = proj(hipX, 0, KEEPER_Z);
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y, (0.5 + dive * 0.5) * k, 0.1 * k, 0, 0, 6.29);
      ctx.fill();

      const limb = (names: Joint[], width: number) => {
        ctx.lineWidth = width;
        ctx.beginPath();
        names.forEach((n, i) => {
          const p = at(n);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      };
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // two passes: a pale rim where the floodlights catch him, then the dark body
      for (const [color, extra] of [["rgba(196, 214, 202, 0.5)", 2.4], ["#0a0d0b", 0]] as const) {
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        limb(["hipL", "knL", "ftL"], 0.15 * k + extra);
        limb(["hipR", "knR", "ftR"], 0.15 * k + extra);
        limb(["shL", "elL", "haL"], 0.11 * k + extra);
        limb(["shR", "elR", "haR"], 0.11 * k + extra);
        ctx.lineWidth = 0.1 * k + extra;
        ctx.beginPath();
        (["shL", "shR", "hipR", "hipL"] as Joint[]).forEach((n, i) => {
          const p = at(n);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        const head = at("head");
        ctx.beginPath();
        ctx.arc(head.x, head.y, 0.125 * k + extra / 2, 0, 6.29);
        ctx.fill();
      }
      ctx.fillStyle = "#f4f6f1";
      for (const hand of ["haL", "haR"] as Joint[]) {
        const p = at(hand);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 0.095 * k, 0, 6.29);
        ctx.fill();
      }
    };

    const drawBall = () => {
      const shadow = proj(ball.x, 0, ball.z);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.5 / (1 + ball.y * 1.6)})`;
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, BALL_R * shadow.k * (1.15 + ball.y * 0.3), BALL_R * shadow.k * 0.36, 0, 0, 6.29);
      ctx.fill();

      trail.forEach((t, i) => {
        const p = proj(t.x, t.y, t.z);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.05 + i * 0.022})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, BALL_R * p.k * (0.55 + i * 0.06), 0, 6.29);
        ctx.fill();
      });

      const p = proj(ball.x, ball.y, ball.z);
      const r = BALL_R * p.k;
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, 6.29);
      ctx.clip();
      const shade = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.45, r * 0.1, p.x, p.y, r * 1.05);
      shade.addColorStop(0, "#ffffff");
      shade.addColorStop(0.55, "#dfe3dc");
      shade.addColorStop(1, "#6f7771");
      ctx.fillStyle = shade;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      // panels: rotate the icosahedron corners with the ball's spin, draw the ones facing us
      const ca = Math.cos(ball.spinA);
      const sa = Math.sin(ball.spinA);
      const cb = Math.cos(ball.spinB);
      const sb = Math.sin(ball.spinB);
      for (const [x0, y0, z0] of PANELS) {
        const y1 = y0 * ca - z0 * sa;
        const z1 = y0 * sa + z0 * ca;
        const x2 = x0 * cb + z1 * sb;
        const z2 = -x0 * sb + z1 * cb;
        if (z2 > -0.08) continue;
        const facing = -z2;
        ctx.fillStyle = `rgba(14, 18, 16, ${0.3 + 0.62 * facing})`;
        ctx.beginPath();
        ctx.ellipse(p.x + x2 * r, p.y - y1 * r, r * 0.3 * (0.35 + 0.65 * facing), r * 0.3, Math.atan2(-y1, x2), 0, 6.29);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawAim = () => {
      if (!aim || phase !== "idle") return;
      const p = proj(aim.x, aim.y, GOAL_Z);
      const r = 0.2 * p.k;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, 6.29);
      ctx.moveTo(p.x - r * 1.5, p.y);
      ctx.lineTo(p.x - r * 0.5, p.y);
      ctx.moveTo(p.x + r * 0.5, p.y);
      ctx.lineTo(p.x + r * 1.5, p.y);
      ctx.moveTo(p.x, p.y - r * 1.5);
      ctx.lineTo(p.x, p.y - r * 0.5);
      ctx.moveTo(p.x, p.y + r * 0.5);
      ctx.lineTo(p.x, p.y + r * 1.5);
      ctx.stroke();
    };

    const draw = () => {
      if (W === 0) return;
      ctx.save();
      if (shake > 0 && !calm) ctx.translate(Math.sin(clock * 90) * 5 * shake, Math.cos(clock * 77) * 4 * shake);
      drawStadium();
      drawPitch();
      drawNet();
      const ballBehindKeeper = ball.z > KEEPER_Z;
      if (ballBehindKeeper) drawBall();
      drawFrame();
      drawKeeper();
      drawAim();
      if (!ballBehindKeeper) drawBall();
      ctx.restore();

      // fade the edges into the page
      const edge = ctx.createRadialGradient(W / 2, H * 0.5, W * 0.3, W / 2, H * 0.5, W * 0.72);
      edge.addColorStop(0, "rgba(6, 12, 9, 0)");
      edge.addColorStop(1, "rgba(6, 12, 9, 0.92)");
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, W, H);
    };

    repaint = draw;

    // --- input
    const local = (e: PointerEvent | MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      if (!calm) {
        cam.wantX = ((p.x / W) * 2 - 1) * 0.55;
        cam.wantY = 1.5 - ((p.y / H) * 2 - 1) * 0.18;
      }
      aim = e.pointerType === "mouse" ? toGoalPlane(p.x, p.y) : null;
    };
    const onLeave = () => {
      cam.wantX = 0;
      cam.wantY = 1.5;
      aim = null;
    };
    const onClick = (e: MouseEvent) => {
      const p = local(e);
      const t = toGoalPlane(p.x, p.y);
      shoot(t.x, t.y);
    };
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("click", onClick);

    // --- loop, paused while the canvas is off screen
    let raf = 0;
    let last = performance.now();
    let visible = true;
    const frame = (now: number) => {
      const dt = Math.min(0.034, (now - last) / 1000);
      last = now;
      update(dt);
      draw();
      if (visible) raf = requestAnimationFrame(frame);
    };
    const watcher = new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry.isIntersecting;
      if (visible && !was) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    });
    watcher.observe(canvas);
    // Paint once straight away so the scene is there even before the first animation frame.
    draw();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      watcher.disconnect();
      resizer.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("click", onClick);
    };
  }, []);

  return (
    <div>
      <canvas
        ref={canvasRef}
        className="block aspect-[10/7] w-full cursor-crosshair touch-manipulation rounded-md"
        role="img"
        aria-label="পেনাল্টি শটের দৃশ্য: গোলপোস্ট, গোলকিপার আর পেনাল্টি স্পটে বল"
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <p aria-live="polite" className={`font-semibold ${result === "goal" ? "text-yellow" : result === "save" ? "text-chalk" : "text-mute"}`}>
          {result === "goal" ? "গোওওল!" : result === "save" ? "গোলকিপার ঠেকিয়ে দিল" : "গোলের যেখানে চান সেখানে চাপ দিয়ে শট নিন"}
        </p>
        <p className="board digits flex shrink-0 gap-3 px-3 py-1 text-base">
          <span>
            গোল <span className="text-yellow">{tally.goals}</span>
          </span>
          <span>
            সেভ <span className="text-yellow">{tally.saves}</span>
          </span>
        </p>
      </div>
      {/* Keyboard route: these appear when focused. */}
      <div className="sr-only flex gap-2 focus-within:not-sr-only focus-within:mt-3">
        {(
          [
            ["বামে শট নিন", -2.6],
            ["মাঝে শট নিন", 0],
            ["ডানে শট নিন", 2.6],
          ] as const
        ).map(([label, x]) => (
          <button key={label} type="button" className="btn-ghost" onClick={() => shootRef.current(x, randomHeight())}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
