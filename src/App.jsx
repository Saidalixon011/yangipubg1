import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Crosshair, Backpack, Mic, MicOff, MessageSquare, Settings, Skull,
  Shield, Plane, ArrowDownToLine, Plus, HeartHandshake, Car, Bomb,
  ChevronUp, ChevronDown, ChevronLeft, ChevronRight, X, Megaphone,
  AlertTriangle, Rocket, LifeBuoy, ArrowUp, ZoomIn, DoorOpen, Volume2,
  Trophy, Layers, Play, Radio, Users,
} from 'lucide-react';
import './App.css';

const WORLD_W = 2800;
const WORLD_H = 2800;
const LOBBY_SEC = 20;
const ZONE_WAIT_SEC = 120;
const ZONE_SHRINK_SEC = 60;
const MAX_PLANE_PASSES = 5;
const RECALL_LOCK_ALIVE = 25;

const STORAGE_KEY = 'erangel_tpp_save_v1';

const loadSaveData = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      level: typeof parsed.level === 'number' && parsed.level >= 1 ? parsed.level : 14,
      xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? parsed.xp : 650,
      skins: Array.isArray(parsed.skins) && parsed.skins.length ? parsed.skins : ['Erangel Ranger', 'Night Ops'],
    };
  } catch {
    return null;
  }
};

const WEAPONS = {
  akm: { name: 'AKM', mag: 30, dmg: 20, speed: 15.5, fireRate: 7, spread: 0.045, zoom: 1.25, color: '#fde047' },
  m416: { name: 'M416', mag: 35, dmg: 18, speed: 17.5, fireRate: 6, spread: 0.025, zoom: 1.38, color: '#fbbf24' },
  awm: { name: 'AWM', mag: 5, dmg: 85, speed: 24, fireRate: 34, spread: 0.002, zoom: 1.75, color: '#38bdf8' },
};

const COLLECTION_ITEMS = [
  { id: 'ranger', name: 'Erangel Ranger', xpGain: 250, lvlGain: 0 },
  { id: 'night', name: 'Night Ops', xpGain: 300, lvlGain: 0 },
  { id: 'fox', name: 'Desert Fox', xpGain: 450, lvlGain: 1 },
  { id: 'cyber', name: 'Cyber Squad', xpGain: 600, lvlGain: 1 },
  { id: 'phantom', name: 'Phantom Recon', xpGain: 800, lvlGain: 2 },
  { id: 'gold', name: 'Golden Drop', xpGain: 1000, lvlGain: 3 },
];

const QUICK_CHATS = [
  { id: 'help', label: 'Help! Help!', speak: 'Help! Help me!', reply: 'On my way, hold on!', Icon: LifeBuoy },
  { id: 'come', label: 'Come here!', speak: 'Please come here!', reply: 'Roger that, moving!', Icon: Megaphone },
  { id: 'enemy', label: 'Enemy!', speak: 'Enemies ahead!', reply: 'Copy, throwing grenade!', Icon: AlertTriangle },
  { id: 'go', label: 'Let’s go!', speak: 'Let us move to the safe zone!', reply: 'Heading to the zone!', Icon: Rocket },
];

const speakVoice = (text, enabled, volume = 1, rate = 1.08, pitch = 1.0) => {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = Math.max(0.6, Math.min(1.6, rate));
    u.pitch = Math.max(0.6, Math.min(1.5, pitch));
    u.volume = Math.max(0.1, Math.min(1, volume));
    window.speechSynthesis.speak(u);
  } catch {}
};

let audioCtx = null;
let masterGain = null;
const ensureAudio = (volume = 1) => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
    masterGain = audioCtx.createGain();
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  if (masterGain) masterGain.gain.value = Math.max(0.05, Math.min(2.2, volume * 1.6));
  return audioCtx;
};

const playSound = (type, enabled = true, volume = 1, distScale = 1) => {
  if (!enabled || type === 'shoot' || type === 'awm') return;
  try {
    const ctx = ensureAudio(volume);
    if (!ctx || !masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(masterGain);
    const now = ctx.currentTime;
    const v = Math.max(0.02, 0.24 * Math.max(0.15, Math.min(1, distScale)));

    if (type === 'boom') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(92, now);
      osc.frequency.exponentialRampToValueAtTime(16, now + 0.42);
      gain.gain.setValueAtTime(v * 2.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.start(now); osc.stop(now + 0.46);
    } else if (type === 'step') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(130 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.065);
      gain.gain.setValueAtTime(v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.start(now); osc.stop(now + 0.08);
    } else if (type === 'portal') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(940, now + 0.55);
      gain.gain.setValueAtTime(v * 1.5, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.start(now); osc.stop(now + 0.62);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(type === 'zone' ? 560 : 360, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.25);
      gain.gain.setValueAtTime(v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      osc.start(now); osc.stop(now + 0.28);
    }
  } catch {}
};

const formatTimer = (sec) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
};

const createErangelBuildings = () => [
  { id: 'b1', x: 560, y: 520, w: 200, h: 90, name: 'POCHINKI', door: { x: 660, y: 610 } },
  { id: 'b2', x: 1320, y: 680, w: 240, h: 95, name: 'SCHOOL', door: { x: 1440, y: 775 } },
  { id: 'b3', x: 2020, y: 580, w: 180, h: 120, name: 'GEORGOPOL', door: { x: 2110, y: 700 } },
  { id: 'b4', x: 780, y: 1380, w: 240, h: 95, name: 'ROZHOK', door: { x: 900, y: 1475 } },
  { id: 'b5', x: 1620, y: 1420, w: 200, h: 130, name: 'MYLTA', door: { x: 1720, y: 1550 } },
  { id: 'b6', x: 540, y: 2080, w: 220, h: 95, name: 'MILITARY', door: { x: 650, y: 2175 } },
  { id: 'b7', x: 1290, y: 2180, w: 260, h: 95, name: 'NOVOREPNOYE', door: { x: 1420, y: 2275 } },
  { id: 'b8', x: 2120, y: 1980, w: 170, h: 150, name: 'SOSNOVKA', door: { x: 2205, y: 2130 } },
];

const createRecallTowers = () => [
  { id: 'rt1', name: 'SHIMOL TOWER', x: 760, y: 680, r: 85 },
  { id: 'rt2', name: 'MARKAZ TOWER', x: 1450, y: 1420, r: 85 },
  { id: 'rt3', name: 'JANUB TOWER', x: 2060, y: 2120, r: 85 },
];

const hitBuilding = (x, y, r, buildings, floor = 0) =>
  floor === 0 && buildings.some((o) => x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h);

const findSafePoint = (x, y, r, buildings) => {
  const sx = Math.max(80, Math.min(WORLD_W - 80, x));
  const sy = Math.max(80, Math.min(WORLD_H - 80, y));
  if (!hitBuilding(sx, sy, r, buildings, 0)) return { x: sx, y: sy };
  for (let dist = 40; dist <= 280; dist += 40) {
    for (const [dx, dy] of [[dist, 0], [-dist, 0], [0, dist], [0, -dist], [dist, dist], [-dist, -dist]]) {
      const nx = Math.max(80, Math.min(WORLD_W - 80, sx + dx));
      const ny = Math.max(80, Math.min(WORLD_H - 80, sy + dy));
      if (!hitBuilding(nx, ny, r, buildings, 0)) return { x: nx, y: ny };
    }
  }
  return { x: WORLD_W / 2, y: WORLD_H / 2 + 200 };
};

const randomScatterTarget = () => ({
  x: 140 + Math.random() * (WORLD_W - 280),
  y: 140 + Math.random() * (WORLD_H - 280),
});

const createEntities = (difficulty, buildings) => {
  const mult = difficulty === 'hard' ? 1.3 : difficulty === 'easy' ? 0.85 : 1.0;
  const entities = [];
  const allyNames = ['Sardor', 'Javohir', 'Bekzod'];

  for (let i = 0; i < 3; i++) {
    const t = randomScatterTarget();
    const safe = findSafePoint(t.x, t.y, 20, buildings);
    entities.push({
      id: `ally-${i}`, name: allyNames[i], badgeNum: i + 2, squadId: 0, x: safe.x, y: safe.y,
      hp: 100, maxHp: 100, kills: 0, medkits: 2, grenades: 3, angle: -Math.PI / 2, speed: 3.1, fireCd: 18,
      stance: 'stand', walkPhase: Math.random() * 6, jumpZ: 0, jumpVel: 0, floor: 0, buildingId: null,
      alive: true, knocked: false, helpCooldown: 0, extracted: false, inPlane: false, parachuting: false,
      dropTarget: t, dropProgress: 0.05 + Math.random() * 0.9,
      patrolDir: Math.random() * Math.PI * 2, patrolTimer: 40 + Math.random() * 80,
      inCarId: null, seatIdx: i,
    });
  }

  for (let sq = 1; sq <= 24; sq++) {
    for (let m = 0; m < 4; m++) {
      const t = randomScatterTarget();
      const safe = findSafePoint(t.x, t.y, 20, buildings);
      entities.push({
        id: `bot-${sq}-${m}`, name: `T${sq}_B${m + 1}`, squadId: sq, x: safe.x, y: safe.y,
        hp: 100, maxHp: 100, kills: 0, medkits: 2, grenades: 3, angle: Math.random() * Math.PI * 2,
        speed: (1.5 + Math.random() * 0.6) * mult, fireCd: 22 + Math.random() * 30,
        dropTarget: t, dropProgress: 0.03 + Math.random() * 0.94, inPlane: false, parachuting: false,
        stance: 'stand', walkPhase: Math.random() * 6, jumpZ: 0, jumpVel: 0, floor: 0, buildingId: null,
        alive: true, knocked: false, helpCooldown: 0, extracted: false, inCarId: null, seatIdx: m,
      });
    }
  }
  return entities;
};

const createVehicles = () => [
  { id: 'car-1', x: WORLD_W / 2 + 120, y: WORLD_H / 2 + 100, angle: 0, speed: 0, color: '#3b4958', driverId: null },
  { id: 'car-2', x: 750, y: 800, angle: 0.4, speed: 0, color: '#854d0e', driverId: null },
  { id: 'car-3', x: 1850, y: 1200, angle: -0.6, speed: 0, color: '#166534', driverId: null },
  { id: 'car-4', x: 1150, y: 2050, angle: 1.2, speed: 0, color: '#1e3a8a', driverId: null },
  { id: 'car-5', x: 2200, y: 1850, angle: 2.1, speed: 0, color: '#7f1d1d', driverId: null },
  { id: 'car-6', x: 600, y: 1650, angle: 0.9, speed: 0, color: '#115e59', driverId: null },
];

const createLoot = () => {
  const types = ['med', 'bag', 'ammo', 'grenade', 'm416', 'awm'];
  return Array.from({ length: 56 }, (_, i) => ({
    x: 180 + Math.random() * (WORLD_W - 360),
    y: 180 + Math.random() * (WORLD_H - 360),
    type: types[i % types.length], level: i % 2 === 0 ? 2 : 3, isBox: false, active: true,
  }));
};

const drawBadgeNum = (ctx, x, y, num, bg) => {
  ctx.save();
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(x - 11, y - 48, 22, 16, 4); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 11px Inter, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(num), x, y - 36);
  ctx.restore();
};

const drawPortalEffect = (ctx, x, y, tick, scale = 1) => {
  ctx.save();
  ctx.translate(x, y);
  const pulse = 1 + Math.sin(tick * 0.22) * 0.14;
  ctx.rotate(tick * 0.11);

  const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, 56 * scale * pulse);
  grad.addColorStop(0, 'rgba(250, 204, 21, 0.95)');
  grad.addColorStop(0.45, 'rgba(56, 189, 248, 0.72)');
  grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, 56 * scale * pulse, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(0, 0, 34 * scale, 0, Math.PI * 1.45); ctx.stroke();
  ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 22 * scale, Math.PI, Math.PI * 2.35); ctx.stroke();
  ctx.restore();
};

const drawRealisticVehicle = (ctx, v) => {
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.rotate(v.angle);

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.roundRect(-36, -15, 72, 38, 10); ctx.fill();

  ctx.fillStyle = '#090d12';
  [[-22, -22], [15, -22], [-22, 15], [15, 15]].forEach(([wx, wy]) => {
    ctx.beginPath(); ctx.roundRect(wx, wy, 14, 7, 2); ctx.fill();
  });

  ctx.fillStyle = v.color;
  ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.roundRect(-34, -19, 68, 38, 8); ctx.fill(); ctx.stroke();

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(30, -16, 6, 32);
  ctx.fillRect(-36, -15, 5, 30);

  ctx.fillStyle = '#38bdf8';
  ctx.beginPath(); ctx.roundRect(-14, -15, 32, 30, 4); ctx.fill();
  ctx.fillStyle = v.color;
  ctx.beginPath(); ctx.roundRect(-20, -13, 24, 26, 4); ctx.fill();

  ctx.fillStyle = '#fef08a';
  ctx.fillRect(33, -14, 3, 7);
  ctx.fillRect(33, 7, 3, 7);
  ctx.restore();
};

const drawAllyPeekingFromWindow = (ctx, car, ally) => {
  const side = ally.seatIdx % 2 === 0 ? -1 : 1;
  const along = ally.seatIdx === 0 ? 6 : -10;
  const px = car.x + Math.cos(car.angle) * along - Math.sin(car.angle) * side * 22;
  const py = car.y + Math.sin(car.angle) * along + Math.cos(car.angle) * side * 22;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(ally.angle);
  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.roundRect(4, -2, 22, 5, 2); ctx.fill();
  ctx.fillStyle = '#14532d';
  ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  drawBadgeNum(ctx, px, py + 14, ally.badgeNum, '#16a34a');
};

const drawRealSoldierTPP = (ctx, x, y, angle, opts) => {
  const {
    squadId = 0, isPlayer = false, stance = 'stand', walkPhase = 0,
    moving = false, weapon = 'akm', jumpZ = 0, parachute = false,
    knocked = false, bagLevel = 1, hasWeapon = true, floor = 0, badgeNum = null,
  } = opts;

  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = jumpZ > 4 ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(0, 7, 19, 12, 0, 0, Math.PI * 2); ctx.fill();

  const lift = jumpZ * 0.65 + (floor === 2 ? 12 : 0);
  ctx.translate(0, -lift);

  if (parachute) {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.95)';
    ctx.strokeStyle = squadId === 0 ? '#2563eb' : '#dc2626'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, -56, 40, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  ctx.rotate(angle);
  if (knocked || stance === 'prone') {
    ctx.fillStyle = isPlayer ? '#1e3a8a' : squadId === 0 ? '#14532d' : '#7f1d1d';
    ctx.beginPath(); ctx.roundRect(-22, -9, 36, 18, 6); ctx.fill();
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(12, 0, 8.5, 0, Math.PI * 2); ctx.fill();
    if (knocked) {
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    if (badgeNum) drawBadgeNum(ctx, x, y - lift + 12, badgeNum, knocked ? '#d97706' : isPlayer ? '#eab308' : '#16a34a');
    return;
  }

  const stride = moving && jumpZ < 2 ? Math.sin(walkPhase) * 7 : 0;
  const crouchScale = stance === 'crouch' ? 0.84 : 1.0;
  const roofScale = floor === 2 ? 1.12 : 1.0;
  ctx.scale(crouchScale * roofScale, crouchScale * roofScale);

  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.roundRect(-10 + stride, -11, 14, 7, 3); ctx.roundRect(-10 - stride, 4, 14, 7, 3); ctx.fill();

  const bagW = bagLevel >= 3 ? 13 : bagLevel === 2 ? 11 : 9;
  ctx.fillStyle = bagLevel >= 3 ? '#7c3aed' : bagLevel === 2 ? '#b45309' : '#57534e';
  ctx.beginPath(); ctx.roundRect(-18, -bagW, bagW, bagW * 2, 4); ctx.fill();

  ctx.fillStyle = isPlayer ? '#2563eb' : squadId === 0 ? '#16a34a' : '#dc2626';
  ctx.beginPath(); ctx.roundRect(-9, -14, 20, 28, 6); ctx.fill();

  if (hasWeapon) {
    const gunLen = weapon === 'awm' ? 34 : weapon === 'm416' ? 27 : 24;
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.roundRect(6, 2, gunLen, 6, 2); ctx.fill();
  }

  ctx.fillStyle = isPlayer ? '#1e293b' : squadId === 0 ? '#14532d' : '#450a0a';
  ctx.beginPath(); ctx.arc(1, 0, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = isPlayer ? '#38bdf8' : squadId === 0 ? '#4ade80' : '#ef4444';
  ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(1, 0, 9.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  if (badgeNum) drawBadgeNum(ctx, x, y - lift, badgeNum, isPlayer ? '#eab308' : '#16a34a');
};

const drawPlane = (ctx, x, y, angle, tick) => {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-64, -44); ctx.lineTo(-220, -52); ctx.moveTo(-64, 44); ctx.lineTo(-220, 52); ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.beginPath(); ctx.moveTo(16, -12); ctx.lineTo(-22, -112); ctx.lineTo(-42, -108); ctx.lineTo(-24, -12); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16, 12); ctx.lineTo(-22, 112); ctx.lineTo(-42, 108); ctx.lineTo(-24, 12); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-38, -112, 16, 8);
  ctx.fillRect(-38, 104, 16, 8);

  ctx.fillStyle = '#64748b';
  ctx.beginPath(); ctx.moveTo(-58, -8); ctx.lineTo(-86, -42); ctx.lineTo(-98, -36); ctx.lineTo(-76, -6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-58, 8); ctx.lineTo(-86, 42); ctx.lineTo(-98, 36); ctx.lineTo(-76, 6); ctx.closePath(); ctx.fill();

  const propR = 14 + Math.sin(tick * 0.9) * 3;
  [-72, -40, 40, 72].forEach((py) => {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.roundRect(-18, py - 7, 32, 14, 4); ctx.fill();
    ctx.fillStyle = 'rgba(241, 245, 249, 0.35)';
    ctx.beginPath(); ctx.ellipse(16, py, 3.5, propR, 0, 0, Math.PI * 2); ctx.fill();
  });

  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-78, -18, 152, 36, 18); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath(); ctx.roundRect(42, -11, 22, 22, 6); ctx.fill();
  ctx.restore();
};

const makePlanePass = (passIdx) => {
  const angles = [0, 0.25, -0.25, 0.14, -0.14];
  const ang = angles[passIdx % angles.length];
  const y1 = 280 + ((passIdx * 510) % (WORLD_H - 560));
  return { x: 90, y: y1, angle: ang, vx: Math.cos(ang) * 7.2, vy: Math.sin(ang) * 7.2, active: true, passNumber: passIdx + 1 };
};

const MenuOperatorSvg = ({ badge = '1', accent = '#eab308', height = 148 }) => (
  <svg width={Math.round(height * 0.56)} height={height} viewBox="0 0 90 160" className="menu-op-svg">
    <ellipse cx="45" cy="150" rx="24" ry="6" fill="rgba(0,0,0,0.45)" />
    <rect x="20" y="54" width="14" height="44" rx="5" fill="#1e293b" stroke={accent} strokeWidth="1.5" />
    <rect x="33" y="96" width="10" height="44" rx="4" fill="#0f172a" />
    <rect x="47" y="96" width="10" height="44" rx="4" fill="#0f172a" />
    <rect x="29" y="52" width="32" height="48" rx="8" fill="#1e293b" stroke={accent} strokeWidth="2" />
    <circle cx="45" cy="36" r="14" fill="#0f172a" stroke={accent} strokeWidth="2" />
    <rect x="52" y="66" width="28" height="8" rx="2" fill="#334155" />
    <rect x="33" y="4" width="24" height="16" rx="4" fill={accent} />
    <text x="45" y="16" textAnchor="middle" fill="#090d12" fontSize="11" fontWeight="900">{badge}</text>
  </svg>
);

export default function App() {
  const saved = useRef(loadSaveData()).current;

  const canvasRef = useRef(null);
  const minimapRef = useRef(null);
  const bigmapRef = useRef(null);
  const reloadTimerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const victoryTimerRef = useRef(null);
  const matchIdRef = useRef(0);

  const [menuTab, setMenuTab] = useState('play');
  const [playerLevel, setPlayerLevel] = useState(saved ? saved.level : 14);
  const [playerXp, setPlayerXp] = useState(saved ? saved.xp : 650);
  const [unlockedSkins, setUnlockedSkins] = useState(saved ? saved.skins : ['Erangel Ranger', 'Night Ops']);

  const [phase, setPhase] = useState('menu');
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState('audio');
  const [showBigMap, setShowBigMap] = useState(false);
  const [showChatWheel, setShowChatWheel] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [lobbySec, setLobbySec] = useState(LOBBY_SEC);
  const [planePass, setPlanePass] = useState(1);
  const [aimZoom, setAimZoom] = useState(false);
  const [playerFloor, setPlayerFloor] = useState(0);
  const [soloLastMan, setSoloLastMan] = useState(false);
  const [allyMode, setAllyMode] = useState('follow');
  const [nearbyHealAlly, setNearbyHealAlly] = useState(null);

  const [settings, setSettings] = useState({
    sound: true, masterVol: 1.0, voiceVol: 1.0, voiceRate: 1.08, voicePitch: 1.0,
    stepVol: 0.95, footsteps: true, chatSound: true, voiceChat: true,
    autoAim: false, botSmartAction: true, difficulty: 'normal',
    showMinimap: true, showMobileControls: true, highContrastZone: true,
  });

  const [hp, setHp] = useState(100);
  const [medkits, setMedkits] = useState(2);
  const [grenades, setGrenades] = useState(3);
  const [bagLevel, setBagLevel] = useState(1);
  const [healProgress, setHealProgress] = useState(0);
  const [isHealing, setIsHealing] = useState(false);
  const [reviveProgress, setReviveProgress] = useState(0);
  const [isReviving, setIsReviving] = useState(false);
  const [weaponKey, setWeaponKey] = useState('akm');
  const [ammo, setAmmo] = useState(WEAPONS.akm.mag);
  const [reloading, setReloading] = useState(false);
  const [kills, setKills] = useState(0);
  const [aliveCount, setAliveCount] = useState(100);
  const [squadStatus, setSquadStatus] = useState([]);
  const [stance, setStance] = useState('stand');
  const [zoneRadius, setZoneRadius] = useState(1800);
  const [zoneLabel, setZoneLabel] = useState('KO‘K / OQ 2:00');
  const [toast, setToast] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        level: playerLevel,
        xp: playerXp,
        skins: unlockedSkins,
      }));
    } catch {}
  }, [playerLevel, playerXp, unlockedSkins]);

  const claimCollectionItem = useCallback((item) => {
    setUnlockedSkins((prev) => (prev.includes(item.name) ? prev : [...prev, item.name]));
    setPlayerXp((prevXp) => {
      const total = prevXp + item.xpGain;
      const extraLevels = Math.floor(total / 1000) + item.lvlGain;
      if (extraLevels > 0) {
        setPlayerLevel((lvl) => lvl + extraLevels);
      }
      return total % 1000;
    });
  }, []);

  const stateRef = useRef({
    player: {
      x: WORLD_W / 2, y: WORLD_H / 2, angle: 0, hp: 100, medkits: 2, grenades: 3,
      bagLevel: 1, ammo: 30, weapon: 'akm', stance: 'stand', reloading: false, walkPhase: 0,
      jumpZ: 0, jumpVel: 0, altitude: 0, carId: null, floor: 0, buildingId: null,
    },
    plane: makePlanePass(0), planePassIndex: 0, playerDroppedOnce: false, allyMode: 'follow',
    lobbyTimer: LOBBY_SEC, aimZoom: false, healing: false, healTimer: 0, revivingId: null, reviveTimer: 0,
    portal: null, victoryPortalActive: false, victoryTimer: 0, soloLastMan: false,
    entities: [], vehicles: [], bullets: [], thrownGrenades: [], explosions: [],
    buildings: createErangelBuildings(), recallTowers: createRecallTowers(), loot: [],
    keys: {}, mouse: { x: 400, y: 300, down: false }, virtualFire: false,
    zoneRadius: 1800, whiteZoneRadius: 1420,
    zoneCenter: { x: WORLD_W / 2, y: WORLD_H / 2 }, whiteCenter: { x: WORLD_W / 2 + 120, y: WORLD_H / 2 - 90 },
    redZone: { x: 1450, y: 1200, r: 340, timer: 420, active: true },
    zoneMode: 'wait', zoneTimerSec: ZONE_WAIT_SEC, zoneTargetRadius: 1420,
    fireTimer: 0, kills: 0, aliveTotal: 100, phase: 'menu', settings,
  });

  stateRef.current.settings = settings;
  stateRef.current.aimZoom = aimZoom;
  stateRef.current.allyMode = allyMode;

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 2600);
  }, []);

  const startVictoryPortalReturn = useCallback((s, matchId) => {
    if (s.victoryPortalActive) return;
    s.victoryPortalActive = true;
    s.victoryTimer = 155; // ~2.6s portal animatsiya
    playSound('portal', s.settings.sound, s.settings.masterVol);
    showToast('TOP #1! Portal ochildi — menyuga qaytilyapti...');
    clearTimeout(victoryTimerRef.current);
    victoryTimerRef.current = setTimeout(() => {
      if (matchIdRef.current !== matchId) return;
      s.victoryPortalActive = false;
      s.portal = null;
      s.phase = 'menu';
      setPhase('menu');
    }, 2600);
  }, [showToast]);

  const giveHealToAlly = useCallback((allyId) => {
    const s = stateRef.current;
    const p = s.player;
    const ally = s.entities.find((e) => e.id === allyId && e.alive && !e.extracted);
    if (!ally) return;
    if (Math.hypot(ally.x - p.x, ally.y - p.y) > 135) {
      return showToast(`${ally.badgeNum}. ${ally.name} oldingizga kelsin!`);
    }
    ally.hp = Math.min(100, ally.hp + 55);
    ally.knocked = false;
    ally.stance = 'stand';
    if (p.medkits > 0) {
      p.medkits -= 1;
      setMedkits(p.medkits);
    }
    setNearbyHealAlly(null);
    showToast(`+ ${ally.badgeNum}. ${ally.name} ga jon berildi (${Math.round(ally.hp)} HP)!`);
    speakVoice('Thank you, back in action!', s.settings.voiceChat, s.settings.voiceVol, s.settings.voiceRate, s.settings.voicePitch);
  }, [showToast]);

  const triggerPortalExit = useCallback(() => {
    const s = stateRef.current; const p = s.player;
    if (s.phase !== 'playing' || !s.soloLastMan || s.portal) return;
    s.portal = { x: p.x, y: p.y, timer: 95 };
    playSound('portal', s.settings.sound, s.settings.masterVol);
    showToast('PORTAL OCHILDI! Erangel’dan chiqyapsiz...');
  }, [showToast]);

  const sendQuickChat = useCallback((item) => {
    const cfg = stateRef.current.settings;
    setShowChatWheel(false);
    showToast(`Siz: ${item.label} • Jamoadosh: ${item.reply}`);
    playSound('chat', cfg.sound && cfg.chatSound, cfg.masterVol);
    speakVoice(`${item.speak} ${item.reply}`, cfg.voiceChat, cfg.voiceVol, cfg.voiceRate, cfg.voicePitch);
  }, [showToast]);

  const interactDoor = useCallback(() => {
    const s = stateRef.current; const p = s.player;
    if (s.phase !== 'playing' || p.carId) return;
    if (p.floor === 0) {
      const b = s.buildings.find((bld) => Math.hypot(p.x - bld.door.x, p.y - bld.door.y) < 70);
      if (b) { p.floor = 1; p.buildingId = b.id; p.x = b.x + b.w / 2; p.y = b.y + b.h / 2; setPlayerFloor(1); showToast(`${b.name} ichidasiz`); }
    } else if (p.floor === 1) { p.floor = 2; setPlayerFloor(2); showToast('TOMDASIZ!'); }
    else {
      const b = s.buildings.find((bld) => bld.id === p.buildingId);
      p.floor = 0; p.buildingId = null; if (b) { p.x = b.door.x; p.y = b.door.y + 30; } setPlayerFloor(0);
    }
  }, [showToast]);

  const recallTeammate = useCallback((allyId) => {
    const s = stateRef.current;
    if (s.aliveTotal <= RECALL_LOCK_ALIVE) return showToast('25 ta odam qoldi! Recall yopiq.');
    const nearTower = s.recallTowers.find((t) => Math.hypot(s.player.x - t.x, s.player.y - t.y) <= t.r + 70);
    if (!nearTower) return showToast('3 ta chaqirish qurilmasidan biriga yaqinlashing!');
    const ally = s.entities.find((e) => e.id === allyId);
    if (!ally || ally.alive) return;
    const safe = findSafePoint(nearTower.x + 34, nearTower.y + 24, 18, s.buildings);
    ally.alive = true; ally.knocked = false; ally.stance = 'stand'; ally.extracted = false; ally.hp = 100;
    ally.x = safe.x; ally.y = safe.y; ally.floor = 0;
    showToast(`${nearTower.name}: ${ally.badgeNum}. ${ally.name} qayta chaqirildi!`);
    speakVoice('Please come here!', s.settings.voiceChat, s.settings.voiceVol, s.settings.voiceRate, s.settings.voicePitch);
  }, [showToast]);

  const switchWeapon = useCallback((key) => {
    const p = stateRef.current.player;
    if (p.weapon === key || p.reloading || p.carId) return;
    p.weapon = key; p.ammo = WEAPONS[key].mag; setWeaponKey(key); setAmmo(WEAPONS[key].mag);
  }, []);

  const throwGrenade = useCallback(() => {
    const s = stateRef.current; const p = s.player;
    if (s.phase !== 'playing' || p.grenades <= 0 || p.carId) return;
    const canvas = canvasRef.current; const zoom = s.aimZoom ? WEAPONS[p.weapon].zoom : 1;
    const w = canvas ? canvas.width : window.innerWidth; const h = canvas ? canvas.height : window.innerHeight;
    const camX = Math.max(0, Math.min(WORLD_W - w / zoom, p.x - (w / zoom) / 2));
    const camY = Math.max(0, Math.min(WORLD_H - h / zoom, p.y - (h / zoom) / 2));
    const dx = (camX + s.mouse.x / zoom) - p.x; const dy = (camY + s.mouse.y / zoom) - p.y;
    const angle = Math.atan2(dy, dx); const speed = Math.min(13.5, Math.max(4.5, Math.hypot(dx, dy) * 0.032));
    p.angle = angle; p.grenades -= 1; setGrenades(p.grenades);
    s.thrownGrenades.push({ x: p.x + Math.cos(angle) * 20, y: p.y + Math.sin(angle) * 20, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, timer: 48, squadId: 0, owner: 'player' });
  }, []);

  const jumpFromPlane = useCallback(() => {
    const s = stateRef.current;
    if (s.phase !== 'plane') return;
    s.playerDroppedOnce = true;
    s.plane.active = false;
    s.player.x = s.plane.x; s.player.y = s.plane.y; s.player.altitude = 100;
    s.entities.forEach((e) => {
      if (!e.alive || !e.inPlane) return;
      e.inPlane = false; e.parachuting = true; e.jumpZ = 85;
      e.x = s.plane.x + (Math.random() - 0.5) * 180;
      e.y = s.plane.y + (Math.random() - 0.5) * 180;
    });
    s.phase = 'parachute'; setPhase('parachute');
  }, []);

  const triggerJump = useCallback(() => {
    const s = stateRef.current;
    if (s.phase === 'plane') return jumpFromPlane();
    const p = s.player;
    if ((s.phase !== 'playing' && s.phase !== 'lobby') || p.jumpZ > 1 || p.carId) return;
    p.stance = 'stand'; setStance('stand'); p.jumpVel = 6.2;
  }, [jumpFromPlane]);

  const applyMedkit = useCallback(() => {
    const s = stateRef.current; const p = s.player;
    if (s.phase !== 'playing' || s.healing || p.carId || p.medkits <= 0 || p.hp >= 100) return;
    s.healing = true; s.healTimer = 0; setIsHealing(true); setHealProgress(0);
  }, []);

  const toggleCar = useCallback(() => {
    const s = stateRef.current; const p = s.player;
    if (s.phase !== 'playing' || p.floor > 0) return;
    if (p.carId) {
      const car = s.vehicles.find((c) => c.id === p.carId);
      if (car && car.driverId === 'player') car.driverId = null;
      s.entities.forEach((e) => {
        if (e.inCarId === p.carId) {
          const safe = findSafePoint(p.x + (Math.random() - 0.5) * 90, p.y + (Math.random() - 0.5) * 90, 18, s.buildings);
          e.inCarId = null; e.x = safe.x; e.y = safe.y;
        }
      });
      const safe = findSafePoint(p.x + 38, p.y, 18, s.buildings);
      p.carId = null; p.x = safe.x; p.y = safe.y;
      showToast('Mashinadan tushdingiz');
    } else {
      const car = s.vehicles.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < 105);
      if (car) {
        p.carId = car.id; car.driverId = 'player';
        s.entities.forEach((e) => {
          if (e.squadId === 0 && e.alive && !e.extracted && s.allyMode === 'follow') {
            e.inCarId = car.id; e.knocked = false; e.stance = 'stand';
          }
        });
        showToast('Mashinaga mindingiz! Do‘stlar oynadan kallasini chiqarib otadi.');
      }
    }
  }, [showToast]);

  const startRevive = useCallback(() => {
    const s = stateRef.current; const p = s.player;
    if (s.phase !== 'playing' || s.revivingId || p.carId) return;
    const ally = s.entities.find((e) => e.squadId === 0 && e.alive && e.knocked && Math.hypot(e.x - p.x, e.y - p.y) < 110);
    if (!ally) return;
    s.revivingId = ally.id; s.reviveTimer = 0; setIsReviving(true); setReviveProgress(0);
  }, []);

  const triggerReload = useCallback(() => {
    const s = stateRef.current; const p = s.player; const wpn = WEAPONS[p.weapon];
    if (p.reloading || p.ammo === wpn.mag || p.carId) return;
    const currentMatch = matchIdRef.current;
    p.reloading = true; setReloading(true);
    clearTimeout(reloadTimerRef.current);
    reloadTimerRef.current = setTimeout(() => {
      if (matchIdRef.current !== currentMatch) return;
      p.ammo = WEAPONS[p.weapon].mag; p.reloading = false; setAmmo(p.ammo); setReloading(false);
    }, p.weapon === 'awm' ? 1300 : 950);
  }, []);

  const toggleStance = useCallback((target) => {
    const p = stateRef.current.player;
    if (p.jumpZ > 1 || p.carId) return;
    const next = p.stance === target ? 'stand' : target;
    p.stance = next; setStance(next);
  }, []);

  const enterLobbyFromMenu = useCallback(() => {
    matchIdRef.current += 1;
    clearTimeout(reloadTimerRef.current);
    clearTimeout(victoryTimerRef.current);
    const s = stateRef.current; const buildings = createErangelBuildings();
    s.buildings = buildings; s.recallTowers = createRecallTowers();
    s.player = {
      x: WORLD_W / 2, y: WORLD_H / 2 + 80, angle: 0, hp: 100, medkits: 2, grenades: 3,
      bagLevel: 1, ammo: WEAPONS.akm.mag, weapon: 'akm', stance: 'stand', reloading: false, walkPhase: 0,
      jumpZ: 0, jumpVel: 0, altitude: 0, carId: null, floor: 0, buildingId: null,
    };
    s.entities = createEntities(s.settings.difficulty, buildings);
    s.vehicles = createVehicles(); s.bullets = []; s.thrownGrenades = []; s.explosions = []; s.loot = createLoot();
    s.portal = null; s.victoryPortalActive = false; s.victoryTimer = 0; s.soloLastMan = false;
    s.planePassIndex = 0; s.playerDroppedOnce = false;
    s.plane = makePlanePass(0); s.lobbyTimer = LOBBY_SEC; s.zoneRadius = 1800; s.whiteZoneRadius = 1420;
    s.zoneCenter = { x: WORLD_W / 2, y: WORLD_H / 2 }; s.whiteCenter = { x: WORLD_W / 2 + 120, y: WORLD_H / 2 - 90 };
    s.redZone = { x: 1450, y: 1200, r: 340, timer: 420, active: true };
    s.zoneMode = 'wait'; s.zoneTimerSec = ZONE_WAIT_SEC; s.kills = 0; s.aliveTotal = 100;
    s.healing = false; s.revivingId = null; s.phase = 'lobby';
    setNearbyHealAlly(null);
    setPlanePass(1); setSoloLastMan(false); setAimZoom(false); setPlayerFloor(0);
    setHp(100); setMedkits(2); setGrenades(3); setBagLevel(1); setIsHealing(false); setIsReviving(false);
    setWeaponKey('akm'); setAmmo(WEAPONS.akm.mag); setReloading(false); setKills(0); setAliveCount(100); setLobbySec(LOBBY_SEC);
    setSquadStatus(s.entities.filter((e) => e.squadId === 0).map((a) => ({ id: a.id, name: a.name, badgeNum: a.badgeNum, hp: 100, kills: 0, alive: true, knocked: false })));
    setStance('stand'); setZoneRadius(1800); setZoneLabel('KO‘K / OQ 2:00');
    setShowSettings(false); setShowBigMap(false); setShowChatWheel(false); setPhase('lobby');
  }, []);

  useEffect(() => () => {
    clearTimeout(reloadTimerRef.current);
    clearTimeout(toastTimerRef.current);
    clearTimeout(victoryTimerRef.current);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      const code = e.code; const s = stateRef.current;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
      s.keys[code] = true;
      if (code === 'KeyM') return setShowBigMap((v) => !v);
      if (code === 'Escape') { setShowBigMap(false); setShowChatWheel(false); return setShowSettings((v) => !v); }
      if (code === 'KeyV') return setShowChatWheel((v) => !v);
      if (code === 'ShiftRight') return setAimZoom((v) => !v);
      if (s.phase === 'plane' && (code === 'KeyF' || code === 'Space')) return jumpFromPlane();
      if (s.phase === 'lobby' && code === 'Space') return triggerJump();
      if (s.phase !== 'playing') return;
      if (code === 'KeyH') return triggerPortalExit();
      if (code === 'KeyB') return interactDoor();
      if (code === 'Space') triggerJump();
      if (code === 'KeyF') applyMedkit();
      if (code === 'KeyG') toggleCar();
      if (code === 'KeyE') startRevive();
      if (code === 'KeyQ') throwGrenade();
      if (code === 'Digit1') switchWeapon('akm');
      if (code === 'Digit2') switchWeapon('m416');
      if (code === 'Digit3') switchWeapon('awm');
      if (code === 'KeyC') toggleStance('crouch');
      if (code === 'KeyZ') toggleStance('prone');
      if (code === 'KeyR') triggerReload();
    };
    const onKeyUp = (e) => { stateRef.current.keys[e.code] = false; };
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); };
  }, [jumpFromPlane, triggerPortalExit, interactDoor, triggerJump, applyMedkit, toggleCar, startRevive, throwGrenade, switchWeapon, toggleStance, triggerReload]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let raf; let tick = 0;

    const resize = () => { canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight; };
    resize(); window.addEventListener('resize', resize);

    const dropDeathBox = (s, x, y) => { s.loot.push({ x, y, type: Math.random() < 0.5 ? 'med' : 'ammo', level: 2, isBox: true, active: true }); };
    const moveSafe = (e, nx, ny, buildings) => {
      if (!hitBuilding(nx, e.y, 16, buildings, e.floor || 0)) e.x = Math.max(30, Math.min(WORLD_W - 30, nx));
      if (!hitBuilding(e.x, ny, 16, buildings, e.floor || 0)) e.y = Math.max(30, Math.min(WORLD_H - 30, ny));
    };

    const drawMap = (mCtx, mw, mh, isBig) => {
      const s = stateRef.current; const sx = mw / WORLD_W; const sy = mh / WORLD_H;
      const cx = s.zoneCenter.x * sx; const cy = s.zoneCenter.y * sy; const r = s.zoneRadius * sx;
      mCtx.clearRect(0, 0, mw, mh); mCtx.fillStyle = '#183324'; mCtx.fillRect(0, 0, mw, mh);
      mCtx.fillStyle = '#2b353d';
      mCtx.fillRect(0, (WORLD_H / 2 - 36) * sy, mw, 72 * sy);
      mCtx.fillRect((WORLD_W / 2 - 36) * sx, 0, 72 * sx, mh);
      s.buildings.forEach((b) => { mCtx.fillStyle = '#475569'; mCtx.fillRect(b.x * sx, b.y * sy, Math.max(4, b.w * sx), Math.max(4, b.h * sy)); });
      mCtx.save(); mCtx.beginPath(); mCtx.rect(0, 0, mw, mh); mCtx.arc(cx, cy, r, 0, Math.PI * 2, true);
      mCtx.fillStyle = 'rgba(37, 99, 235, 0.25)'; mCtx.fill(); mCtx.restore();
      mCtx.strokeStyle = '#3b82f6'; mCtx.lineWidth = isBig ? 2.5 : 1.5;
      mCtx.beginPath(); mCtx.arc(cx, cy, r, 0, Math.PI * 2); mCtx.stroke();
      mCtx.strokeStyle = '#f8fafc'; mCtx.setLineDash([4, 4]); mCtx.lineWidth = isBig ? 2 : 1.2;
      mCtx.beginPath(); mCtx.arc(s.whiteCenter.x * sx, s.whiteCenter.y * sy, s.whiteZoneRadius * sx, 0, Math.PI * 2); mCtx.stroke();
      mCtx.setLineDash([]);
      s.recallTowers.forEach((t, idx) => {
        mCtx.fillStyle = '#22c55e'; mCtx.beginPath(); mCtx.arc(t.x * sx, t.y * sy, isBig ? 6 : 4, 0, Math.PI * 2); mCtx.fill();
        if (isBig) { mCtx.fillStyle = '#fff'; mCtx.font = 'bold 10px Inter, sans-serif'; mCtx.fillText(`R${idx + 1}`, t.x * sx + 7, t.y * sy + 4); }
      });

      // Xaritada dushmanlar (qizil) va jamoadoshlar (yashil)
      s.entities.forEach((e) => {
        if (!e.alive || e.extracted || e.inPlane) return;
        if (e.squadId === 0) {
          mCtx.fillStyle = e.knocked ? '#f59e0b' : '#22c55e';
          mCtx.beginPath(); mCtx.arc(e.x * sx, e.y * sy, isBig ? 5 : 3.4, 0, Math.PI * 2); mCtx.fill();
        } else {
          mCtx.fillStyle = '#ef4444';
          mCtx.beginPath(); mCtx.arc(e.x * sx, e.y * sy, isBig ? 3.5 : 2.1, 0, Math.PI * 2); mCtx.fill();
        }
      });

      mCtx.fillStyle = '#facc15'; mCtx.beginPath(); mCtx.arc(s.player.x * sx, s.player.y * sy, isBig ? 6 : 4.2, 0, Math.PI * 2); mCtx.fill();
    };

    const loop = () => {
      tick += 1;
      const s = stateRef.current; const p = s.player; const cfg = s.settings;
      if (s.phase === 'menu') { raf = requestAnimationFrame(loop); return; }

      const zoom = s.phase === 'playing' && s.aimZoom && !p.carId ? WEAPONS[p.weapon].zoom : 1;
      const w = canvas.width; const h = canvas.height;
      const viewW = w / zoom; const viewH = h / zoom;
      let playerMoving = false;

      const camX = Math.max(0, Math.min(WORLD_W - viewW, p.x - viewW / 2));
      const camY = Math.max(0, Math.min(WORLD_H - viewH, p.y - viewH / 2));
      const mouseWorldX = camX + s.mouse.x / zoom; const mouseWorldY = camY + s.mouse.y / zoom;

      if (s.victoryPortalActive) {
        s.victoryTimer = Math.max(0, s.victoryTimer - 1);
      }

      if (s.phase === 'lobby' && !showSettings) {
        s.lobbyTimer -= 1 / 60;
        if (tick % 10 === 0) setLobbySec(Math.max(0, Math.ceil(s.lobbyTimer)));
        let dx = 0; let dy = 0;
        if (s.keys['KeyW'] || s.keys['ArrowUp']) dy -= 1; if (s.keys['KeyS'] || s.keys['ArrowDown']) dy += 1;
        if (s.keys['KeyA'] || s.keys['ArrowLeft']) dx -= 1; if (s.keys['KeyD'] || s.keys['ArrowRight']) dx += 1;
        if (dx || dy) { playerMoving = true; p.walkPhase += 0.24; const len = Math.hypot(dx, dy); moveSafe(p, p.x + (dx / len) * 4.2, p.y + (dy / len) * 4.2, s.buildings); }
        p.angle = Math.atan2(mouseWorldY - p.y, mouseWorldX - p.x);
        s.entities.forEach((e) => {
          if (!e.alive) return;
          if (--e.patrolTimer <= 0) { e.patrolDir = Math.random() * Math.PI * 2; e.patrolTimer = 45 + Math.random() * 90; }
          e.angle = e.patrolDir; e.walkPhase += 0.2;
          moveSafe(e, e.x + Math.cos(e.patrolDir) * 2.5, e.y + Math.sin(e.patrolDir) * 2.5, s.buildings);
        });
        if (s.lobbyTimer <= 0) {
          s.planePassIndex = 0; s.plane = makePlanePass(0); setPlanePass(1);
          s.entities.forEach((e) => { e.inPlane = true; e.x = s.plane.x; e.y = s.plane.y; e.dropTarget = randomScatterTarget(); });
          p.x = s.plane.x; p.y = s.plane.y; s.phase = 'plane'; setPhase('plane');
        }
      } else if (s.phase === 'plane' && !showSettings) {
        s.plane.x += s.plane.vx; s.plane.y += s.plane.vy; p.x = s.plane.x; p.y = s.plane.y;
        const progress = Math.max(0, Math.min(1, (s.plane.x - 90) / (WORLD_W - 180)));
        s.entities.forEach((e) => {
          if (!e.alive) return;
          if (e.inPlane) { e.x = s.plane.x; e.y = s.plane.y; if (progress >= e.dropProgress) { e.inPlane = false; e.parachuting = true; e.jumpZ = 100; } }
          else if (e.parachuting) {
            const dx = e.dropTarget.x - e.x; const dy = e.dropTarget.y - e.y; const d = Math.hypot(dx, dy);
            if (d > 10) { e.x += (dx / d) * 6.5; e.y += (dy / d) * 6.5; e.angle = Math.atan2(dy, dx); }
            e.jumpZ -= 1.05;
            if (e.jumpZ <= 0) { e.jumpZ = 0; e.parachuting = false; const safe = findSafePoint(e.x, e.y, 18, s.buildings); e.x = safe.x; e.y = safe.y; }
          }
        });
        if (s.plane.x > WORLD_W - 120 || s.plane.y < 60 || s.plane.y > WORLD_H - 60) {
          if (s.planePassIndex + 1 < MAX_PLANE_PASSES && !s.playerDroppedOnce) {
            s.planePassIndex += 1; s.plane = makePlanePass(s.planePassIndex); setPlanePass(s.planePassIndex + 1);
            showToast(`Samolyot ${s.planePassIndex + 1}/${MAX_PLANE_PASSES}`);
          } else { s.plane.active = false; jumpFromPlane(); }
        }
      } else if (s.phase === 'parachute' && !showSettings) {
        p.altitude -= 0.9;
        if (s.keys['KeyW'] || s.keys['ArrowUp']) p.y -= 5.2; if (s.keys['KeyS'] || s.keys['ArrowDown']) p.y += 5.2;
        if (s.keys['KeyA'] || s.keys['ArrowLeft']) p.x -= 5.2; if (s.keys['KeyD'] || s.keys['ArrowRight']) p.x += 5.2;
        p.angle = Math.atan2(mouseWorldY - p.y, mouseWorldX - p.x);
        if (p.altitude <= 0) { p.altitude = 0; const safeP = findSafePoint(p.x, p.y, 18, s.buildings); p.x = safeP.x; p.y = safeP.y; s.phase = 'playing'; setPhase('playing'); }
      } else if (s.phase === 'playing' && !showSettings && !showBigMap && !s.victoryPortalActive) {
        if (s.portal) {
          s.portal.timer -= 1;
          if (s.portal.timer <= 0) { s.portal = null; startVictoryPortalReturn(s, matchIdRef.current); }
        }

        s.redZone.timer -= 1;
        if (s.redZone.timer <= 0) { const rz = randomScatterTarget(); s.redZone = { x: rz.x, y: rz.y, r: 340, timer: 540, active: true }; }
        if (tick % 90 === 0 && Math.hypot(p.x - s.redZone.x, p.y - s.redZone.y) < s.redZone.r) {
          playSound('boom', cfg.sound, cfg.masterVol, 0.7);
          s.explosions.push({ x: p.x + (Math.random() - 0.5) * 140, y: p.y + (Math.random() - 0.5) * 140, life: 22 });
          p.hp = Math.max(0, p.hp - 5); setHp(p.hp);
        }

        s.zoneTimerSec -= 1 / 60;
        if (s.zoneMode === 'wait') {
          if (s.zoneTimerSec <= 0) { s.zoneMode = 'shrink'; s.zoneTimerSec = ZONE_SHRINK_SEC; s.zoneTargetRadius = s.whiteZoneRadius; playSound('zone', cfg.sound, cfg.masterVol); }
        } else {
          const step = 1 / (ZONE_SHRINK_SEC * 60);
          s.zoneCenter.x += (s.whiteCenter.x - s.zoneCenter.x) * Math.min(0.08, step * 8);
          s.zoneCenter.y += (s.whiteCenter.y - s.zoneCenter.y) * Math.min(0.08, step * 8);
          s.zoneRadius = Math.max(s.zoneTargetRadius, s.zoneRadius - 360 / (ZONE_SHRINK_SEC * 60));
          if (s.zoneTimerSec <= 0) {
            s.zoneMode = 'wait'; s.zoneTimerSec = ZONE_WAIT_SEC;
            s.whiteZoneRadius = Math.max(180, s.zoneRadius - 320);
            const angle = Math.random() * Math.PI * 2;
            const shift = Math.max(80, s.whiteZoneRadius * 0.25);
            s.whiteCenter = {
              x: Math.max(s.whiteZoneRadius + 100, Math.min(WORLD_W - s.whiteZoneRadius - 100, s.zoneCenter.x + Math.cos(angle) * shift)),
              y: Math.max(s.whiteZoneRadius + 100, Math.min(WORLD_H - s.whiteZoneRadius - 100, s.zoneCenter.y + Math.sin(angle) * shift)),
            };
          }
        }
        if (tick % 15 === 0) { setZoneRadius(Math.round(s.zoneRadius)); setZoneLabel(`${s.zoneMode === 'shrink' ? 'KO‘K YURISH' : 'KO‘K/OQ'} ${formatTimer(s.zoneTimerSec)}`); }

        if (p.jumpZ > 0 || p.jumpVel !== 0) { p.jumpZ += p.jumpVel; p.jumpVel -= 0.42; if (p.jumpZ <= 0) { p.jumpZ = 0; p.jumpVel = 0; } }
        if (s.healing) { s.healTimer += 1; setHealProgress(Math.min(100, Math.round((s.healTimer / 140) * 100))); if (s.healTimer >= 140) { s.healing = false; p.medkits = Math.max(0, p.medkits - 1); p.hp = Math.min(100, p.hp + 65); setMedkits(p.medkits); setHp(p.hp); setIsHealing(false); } }
        if (s.revivingId) { const ally = s.entities.find((e) => e.id === s.revivingId); if (!ally || !ally.alive || !ally.knocked) { s.revivingId = null; setIsReviving(false); } else { s.reviveTimer += 1; setReviveProgress(Math.min(100, Math.round((s.reviveTimer / 130) * 100))); if (s.reviveTimer >= 130) { ally.knocked = false; ally.stance = 'stand'; ally.hp = 65; s.revivingId = null; setIsReviving(false); } } }

        if (p.carId) {
          const car = s.vehicles.find((c) => c.id === p.carId);
          if (car) {
            if (s.keys['KeyW'] || s.keys['ArrowUp']) car.speed = Math.min(10.5, car.speed + 0.28);
            else if (s.keys['KeyS'] || s.keys['ArrowDown']) car.speed = Math.max(-4.5, car.speed - 0.22);
            else car.speed *= 0.96;
            if (Math.abs(car.speed) > 0.3) { const d = car.speed > 0 ? 1 : -1; if (s.keys['KeyA'] || s.keys['ArrowLeft']) car.angle -= 0.048 * d; if (s.keys['KeyD'] || s.keys['ArrowRight']) car.angle += 0.048 * d; }
            const nx = car.x + Math.cos(car.angle) * car.speed; const ny = car.y + Math.sin(car.angle) * car.speed;
            if (!hitBuilding(nx, ny, 24, s.buildings, 0)) { car.x = nx; car.y = ny; } else car.speed *= -0.35;
            p.x = car.x; p.y = car.y; p.angle = car.angle;
          }
        } else {
          const speed = p.stance === 'stand' ? 4.2 : p.stance === 'crouch' ? 2.3 : 1.1;
          let dx = 0; let dy = 0;
          if (s.keys['KeyW'] || s.keys['ArrowUp']) dy -= 1; if (s.keys['KeyS'] || s.keys['ArrowDown']) dy += 1;
          if (s.keys['KeyA'] || s.keys['ArrowLeft']) dx -= 1; if (s.keys['KeyD'] || s.keys['ArrowRight']) dx += 1;
          if (dx || dy) { playerMoving = true; p.walkPhase += 0.24; const len = Math.hypot(dx, dy); moveSafe(p, p.x + (dx / len) * speed, p.y + (dy / len) * speed, s.buildings); if (cfg.footsteps && tick % 18 === 0) playSound('step', cfg.sound, cfg.masterVol * cfg.stepVol); }
          p.angle = Math.atan2(mouseWorldY - p.y, mouseWorldX - p.x);
          if (s.fireTimer > 0) s.fireTimer -= 1;
          const wpn = WEAPONS[p.weapon];
          if ((s.mouse.down || s.virtualFire) && s.fireTimer <= 0 && !p.reloading && !s.healing) {
            if (p.ammo > 0) {
              const ang = p.angle + (Math.random() - 0.5) * wpn.spread * (zoom > 1 ? 0.45 : 1);
              s.bullets.push({ owner: 'player', squadId: 0, x: p.x + Math.cos(p.angle) * 26, y: p.y + Math.sin(p.angle) * 26, vx: Math.cos(ang) * wpn.speed, vy: Math.sin(ang) * wpn.speed, dmg: wpn.dmg, life: 95, color: wpn.color });
              p.ammo -= 1; setAmmo(p.ammo); s.fireTimer = wpn.fireRate;
            } else triggerReload();
          }
        }

        if (Math.hypot(p.x - s.zoneCenter.x, p.y - s.zoneCenter.y) > s.zoneRadius && tick % 60 === 0) {
          p.hp = Math.max(0, p.hp - 4); setHp(p.hp);
        }

        s.loot.forEach((l) => {
          if (!l.active || Math.hypot(p.x - l.x, p.y - l.y) > 36) return; l.active = false;
          if (l.type === 'med') { p.medkits += 1; setMedkits(p.medkits); } else if (l.type === 'grenade') { p.grenades += 1; setGrenades(p.grenades); }
          else if (l.type === 'bag') { if (l.level > p.bagLevel) { p.bagLevel = l.level; setBagLevel(l.level); } }
          else if (l.type === 'm416' || l.type === 'awm') switchWeapon(l.type);
          else { p.ammo = WEAPONS[p.weapon].mag; setAmmo(p.ammo); }
        });

        for (let i = s.thrownGrenades.length - 1; i >= 0; i--) {
          const g = s.thrownGrenades[i]; g.x += g.vx; g.y += g.vy; g.vx *= 0.93; g.vy *= 0.93;
          if (--g.timer <= 0) {
            playSound('boom', cfg.sound, cfg.masterVol, 1 - Math.min(0.8, Math.hypot(g.x - p.x, g.y - p.y) / 1400));
            s.explosions.push({ x: g.x, y: g.y, life: 24 });
            s.entities.forEach((e) => {
              if (!e.alive || e.extracted || e.squadId === g.squadId || Math.hypot(e.x - g.x, e.y - g.y) >= 130) return;
              e.hp -= 55;
              if (e.hp <= 15 && e.hp > 0) { e.knocked = true; e.stance = 'prone'; }
              if (e.hp <= 0) { e.alive = false; dropDeathBox(s, e.x, e.y); if (g.owner === 'player') { s.kills += 1; setKills(s.kills); } }
            });
            s.thrownGrenades.splice(i, 1);
          }
        }
        for (let i = s.explosions.length - 1; i >= 0; i--) if (--s.explosions[i].life <= 0) s.explosions.splice(i, 1);

        let enemiesAlive = 0; let alliesAlive = 0;
        let closestHealAlly = null;
        const dmgMult = cfg.difficulty === 'hard' ? 1.1 : cfg.difficulty === 'easy' ? 0.6 : 0.85;

        s.entities.forEach((e) => {
          if (!e.alive || e.extracted) return;
          if (e.parachuting) { e.jumpZ = Math.max(0, e.jumpZ - 1.5); if (e.jumpZ <= 0) e.parachuting = false; }
          const outsideZone = Math.hypot(e.x - s.zoneCenter.x, e.y - s.zoneCenter.y) > s.zoneRadius;
          if (outsideZone && tick % 60 === 0) { e.hp -= 6; if (e.hp <= 0) { e.alive = false; dropDeathBox(s, e.x, e.y); return; } }
          if (e.squadId === 0) alliesAlive += 1; else enemiesAlive += 1;

          if (e.helpCooldown > 0) e.helpCooldown -= 1;

          if (e.inCarId && p.carId === e.inCarId) {
            const car = s.vehicles.find((c) => c.id === e.inCarId);
            if (car) {
              e.x = car.x; e.y = car.y;
              const target = s.entities.find((o) => o.alive && !o.extracted && o.squadId !== 0 && Math.hypot(o.x - e.x, o.y - e.y) < 520);
              if (target) {
                e.angle = Math.atan2(target.y - e.y, target.x - e.x);
                if (--e.fireCd <= 0) {
                  s.bullets.push({ owner: e.id, squadId: 0, x: e.x, y: e.y, vx: Math.cos(e.angle) * 14.5, vy: Math.sin(e.angle) * 14.5, dmg: 30, life: 78, color: '#4ade80' });
                  e.fireCd = 16;
                }
              } else {
                e.angle = car.angle + (e.seatIdx % 2 === 0 ? -0.6 : 0.6);
              }
            }
            return;
          }

          if (e.hp <= 10 && e.hp > 0) {
            e.knocked = true; e.stance = 'prone';
            const distToPlayer = Math.hypot(p.x - e.x, p.y - e.y);
            if (e.squadId === 0) {
              if (distToPlayer <= 130) {
                if (!closestHealAlly || distToPlayer < closestHealAlly.dist) {
                  closestHealAlly = { id: e.id, name: e.name, badgeNum: e.badgeNum, hp: Math.round(e.hp), dist: Math.round(distToPlayer), near: true };
                }
                if (e.helpCooldown <= 0) {
                  e.helpCooldown = 360;
                  showToast(`${e.badgeNum}. ${e.name}: Help! Help! (+ bosing)`);
                  speakVoice(`Help! Help! ${e.name} needs healing!`, cfg.voiceChat, cfg.voiceVol, cfg.voiceRate, cfg.voicePitch);
                }
              } else {
                e.angle = Math.atan2(p.y - e.y, p.x - e.x);
                moveSafe(e, e.x + Math.cos(e.angle) * 1.4, e.y + Math.sin(e.angle) * 1.4, s.buildings);
              }
            }
            return;
          }

          e.knocked = false; e.stance = 'stand'; e.walkPhase += 0.16;

          if (e.squadId === 0 && !outsideZone) {
            if (s.allyMode === 'follow') {
              const distP = Math.hypot(p.x - e.x, p.y - e.y);
              if (distP > 130) { e.angle = Math.atan2(p.y - e.y, p.x - e.x); moveSafe(e, e.x + Math.cos(e.angle) * e.speed * 1.15, e.y + Math.sin(e.angle) * e.speed * 1.15, s.buildings); }
            } else {
              if (--e.patrolTimer <= 0) { e.patrolDir = Math.random() * Math.PI * 2; e.patrolTimer = 80 + Math.random() * 120; }
              e.angle = e.patrolDir; moveSafe(e, e.x + Math.cos(e.patrolDir) * e.speed * 0.9, e.y + Math.sin(e.patrolDir) * e.speed * 0.9, s.buildings);
            }
          }
          if (outsideZone) { e.angle = Math.atan2(s.zoneCenter.y - e.y, s.zoneCenter.x - e.x); moveSafe(e, e.x + Math.cos(e.angle) * e.speed * 1.45, e.y + Math.sin(e.angle) * e.speed * 1.45, s.buildings); return; }
          const other = s.entities.find((o) => o.alive && !o.extracted && !o.inPlane && o.squadId !== e.squadId && Math.hypot(o.x - e.x, o.y - e.y) < 390);
          if (other) {
            e.angle = Math.atan2(other.y - e.y, other.x - e.x);
            if (--e.fireCd <= 0) { s.bullets.push({ owner: e.id, squadId: e.squadId, x: e.x, y: e.y, vx: Math.cos(e.angle) * 9.8, vy: Math.sin(e.angle) * 9.8, dmg: (e.squadId === 0 ? 22 : 11) * dmgMult, life: 68, color: e.squadId === 0 ? '#4ade80' : '#fb7185' }); e.fireCd = e.squadId === 0 ? 24 : 46; }
          } else if (e.squadId !== 0) {
            if (--e.patrolTimer <= 0) { e.patrolDir = Math.random() * Math.PI * 2; e.patrolTimer = 90 + Math.random() * 140; }
            e.angle = e.patrolDir; moveSafe(e, e.x + Math.cos(e.patrolDir) * (e.speed * 0.65), e.y + Math.sin(e.angle) * (e.speed * 0.65), s.buildings);
          }
        });

        for (let i = s.bullets.length - 1; i >= 0; i--) {
          const bl = s.bullets[i]; bl.x += bl.vx; bl.y += bl.vy;
          if (--bl.life <= 0 || hitBuilding(bl.x, bl.y, 3, s.buildings, 0)) { s.bullets.splice(i, 1); continue; }
          let hit = false;
          for (const e of s.entities) {
            if (!e.alive || e.extracted || e.inPlane || e.squadId === bl.squadId) continue;
            if (Math.hypot(bl.x - e.x, bl.y - e.y) < 20) {
              e.hp -= bl.dmg;
              if (e.hp <= 10 && e.hp > 0) { e.knocked = true; e.stance = 'prone'; }
              if (e.hp <= 0) { e.alive = false; dropDeathBox(s, e.x, e.y); if (bl.owner === 'player' || bl.squadId === 0) { s.kills += 1; setKills(s.kills); } }
              hit = true; break;
            }
          }
          if (hit) { s.bullets.splice(i, 1); continue; }
          if (bl.squadId !== 0 && Math.hypot(bl.x - p.x, bl.y - p.y) < 20) { p.hp = Math.max(0, p.hp - bl.dmg * 0.6); setHp(Math.round(p.hp)); s.bullets.splice(i, 1); }
        }

        const isLastMan = enemiesAlive === 0 && alliesAlive === 0 && p.hp > 0;
        if (isLastMan !== s.soloLastMan) { s.soloLastMan = isLastMan; setSoloLastMan(isLastMan); }
        const total = enemiesAlive + alliesAlive + (p.hp > 0 ? 1 : 0);
        s.aliveTotal = total;

        if (tick % 12 === 0) {
          setNearbyHealAlly(closestHealAlly);
          setAliveCount(total);
          setSquadStatus(s.entities.filter((e) => e.squadId === 0).map((a) => ({ id: a.id, name: a.name, badgeNum: a.badgeNum, hp: Math.max(0, Math.round(a.hp)), kills: a.kills || 0, alive: a.alive && !a.extracted, knocked: a.knocked })));
        }

        if (p.hp <= 0) { s.phase = 'menu'; setPhase('menu'); }
        else if (enemiesAlive === 0 && s.entities.some((e) => e.squadId !== 0)) {
          startVictoryPortalReturn(s, matchIdRef.current);
        }
      }

      // Ko'p qatlamli Erangel relyefi
      ctx.fillStyle = '#23422d'; ctx.fillRect(0, 0, w, h);
      ctx.save(); ctx.scale(zoom, zoom); ctx.translate(-camX, -camY);

      for (let gx = Math.floor(camX / 240) * 240; gx < camX + viewW; gx += 240) {
        for (let gy = Math.floor(camY / 240) * 240; gy < camY + viewH; gy += 240) {
          ctx.fillStyle = ((gx + gy) / 240) % 2 === 0 ? 'rgba(13, 27, 18, 0.22)' : 'rgba(120, 144, 92, 0.12)';
          ctx.fillRect(gx, gy, 240, 240);
          ctx.fillStyle = 'rgba(146, 118, 79, 0.18)';
          ctx.beginPath(); ctx.ellipse(gx + 120, gy + 120, 52, 28, 0.3, 0, Math.PI * 2); ctx.fill();
        }
      }

      ctx.fillStyle = '#2b353e'; ctx.fillRect(0, WORLD_H / 2 - 38, WORLD_W, 76); ctx.fillRect(WORLD_W / 2 - 38, 0, 76, WORLD_H);
      ctx.strokeStyle = '#eab308'; ctx.setLineDash([22, 18]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, WORLD_H / 2); ctx.lineTo(WORLD_W, WORLD_H / 2); ctx.moveTo(WORLD_W / 2, 0); ctx.lineTo(WORLD_W / 2, WORLD_H); ctx.stroke();
      ctx.setLineDash([]);

      if (s.phase !== 'lobby') {
        ctx.strokeStyle = 'rgba(59,130,246,0.92)'; ctx.lineWidth = cfg.highContrastZone ? 10 : 6; ctx.beginPath(); ctx.arc(s.zoneCenter.x, s.zoneCenter.y, s.zoneRadius, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(248,250,252,0.85)'; ctx.setLineDash([14, 10]); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(s.whiteCenter.x, s.whiteCenter.y, s.whiteZoneRadius, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.14)'; ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.redZone.x, s.redZone.y, s.redZone.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }

      s.recallTowers.forEach((t, idx) => {
        ctx.fillStyle = 'rgba(34, 197, 94, 0.16)'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#16a34a'; ctx.fillRect(t.x - 16, t.y - 16, 32, 32);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Inter, sans-serif'; ctx.fillText(`RECALL ${idx + 1}`, t.x - 30, t.y - 24);
      });

      if (s.portal) drawPortalEffect(ctx, s.portal.x, s.portal.y, tick, 1.35);

      s.buildings.forEach((b) => {
        ctx.fillStyle = '#334155'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
        ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = '#f59e0b'; ctx.fillRect(b.door.x - 16, b.door.y - 5, 32, 10);
      });
      s.loot.forEach((l) => { if (l.active) { ctx.fillStyle = '#eab308'; ctx.fillRect(l.x - 10, l.y - 10, 20, 20); } });

      s.vehicles.forEach((v) => {
        drawRealisticVehicle(ctx, v);
        s.entities.forEach((e) => {
          if (e.inCarId === v.id && e.alive && !e.extracted) {
            if (s.victoryPortalActive && e.squadId === 0) drawPortalEffect(ctx, v.x, v.y, tick, 1.15);
            drawAllyPeekingFromWindow(ctx, v, e);
          }
        });
      });

      s.entities.forEach((e) => {
        if (!e.alive || e.extracted || e.inPlane || e.inCarId) return;
        if (s.victoryPortalActive && e.squadId === 0) drawPortalEffect(ctx, e.x, e.y, tick, 1.0);
        drawRealSoldierTPP(ctx, e.x, e.y, e.angle, { squadId: e.squadId, isPlayer: false, stance: e.stance, walkPhase: e.walkPhase, moving: !e.knocked, weapon: 'akm', knocked: e.knocked, jumpZ: e.jumpZ, parachute: e.parachuting, floor: e.floor, hasWeapon: s.phase !== 'lobby' && !e.parachuting && !e.knocked, badgeNum: e.squadId === 0 ? e.badgeNum : null });
        if (e.squadId === 0 && e.knocked) {
          ctx.fillStyle = '#f59e0b'; ctx.font = 'bold 12px Inter, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('HELP! HELP!', e.x, e.y - 56);
        }
      });

      if (s.phase === 'plane' && s.plane.active) {
        drawPlane(ctx, s.plane.x, s.plane.y, s.plane.angle, tick);
      } else if (!p.carId) {
        if (s.victoryPortalActive) drawPortalEffect(ctx, p.x, p.y, tick, 1.15);
        drawRealSoldierTPP(ctx, p.x, p.y, p.angle, { squadId: 0, isPlayer: true, stance: p.stance, walkPhase: p.walkPhase, moving: playerMoving, weapon: p.weapon, bagLevel: p.bagLevel, floor: p.floor, jumpZ: s.phase === 'parachute' ? p.altitude : p.jumpZ, parachute: s.phase === 'parachute', hasWeapon: s.phase !== 'lobby', badgeNum: 1 });
      }

      s.bullets.forEach((bl) => { ctx.fillStyle = bl.color; ctx.beginPath(); ctx.arc(bl.x, bl.y, 3.8, 0, Math.PI * 2); ctx.fill(); });
      s.thrownGrenades.forEach((g) => { ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(g.x, g.y, 6, 0, Math.PI * 2); ctx.fill(); });
      s.explosions.forEach((ex) => { ctx.fillStyle = `rgba(249,115,22,${ex.life / 24})`; ctx.beginPath(); ctx.arc(ex.x, ex.y, (26 - ex.life) * 5, 0, Math.PI * 2); ctx.fill(); });
      ctx.restore();

      if (cfg.showMinimap && minimapRef.current && s.phase !== 'lobby') drawMap(minimapRef.current.getContext('2d'), 146, 146, false);
      if (showBigMap && bigmapRef.current) drawMap(bigmapRef.current.getContext('2d'), 460, 460, true);
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, [showSettings, showBigMap, jumpFromPlane, showToast, triggerReload, switchWeapon, startVictoryPortalReturn]);

  const bindKey = (code) => ({
    onMouseDown: () => { stateRef.current.keys[code] = true; }, onMouseUp: () => { stateRef.current.keys[code] = false; },
    onMouseLeave: () => { stateRef.current.keys[code] = false; }, onTouchStart: (e) => { e.preventDefault(); stateRef.current.keys[code] = true; },
    onTouchEnd: (e) => { e.preventDefault(); stateRef.current.keys[code] = false; },
  });
  const bindFire = {
    onMouseDown: () => { stateRef.current.virtualFire = true; }, onMouseUp: () => { stateRef.current.virtualFire = false; },
    onTouchStart: (e) => { e.preventDefault(); stateRef.current.virtualFire = true; }, onTouchEnd: (e) => { e.preventDefault(); stateRef.current.virtualFire = false; },
  };

  if (phase === 'menu') {
    return (
      <div className="menu-shell">
        <div className="menu-card">
          <div className="menu-top">
            <div>
              <h1 className="menu-title"><Crosshair size={22} /> ERANGEL TPP</h1>
              <div className="menu-lvl"><Trophy size={15} /> LVL {playerLevel} • XP {playerXp}/1000</div>
            </div>
            <div className="menu-tabs">
              <button className={`wpn-btn ${menuTab === 'play' ? 'active' : ''}`} onClick={() => setMenuTab('play')}>KIRISH</button>
              <button className={`wpn-btn ${menuTab === 'collection' ? 'active' : ''}`} onClick={() => setMenuTab('collection')}><Layers size={13} /> KOLLEKSIYA</button>
            </div>
          </div>

          <div className="menu-squad-stage">
            <MenuOperatorSvg badge="2" accent="#22c55e" height={126} />
            <MenuOperatorSvg badge="1" accent="#eab308" height={162} />
            <MenuOperatorSvg badge="3" accent="#22c55e" height={134} />
            <MenuOperatorSvg badge="4" accent="#22c55e" height={122} />
          </div>

          {menuTab === 'play' ? (
            <div className="menu-body">
              <p className="modal-sub">20s Lobby → Katta Erangel • Samolyot 4–5 marta • Ko‘k/Oq/Qizil zona • 3 ta Recall qurilmasi</p>
              <button className="primary-btn" onClick={enterLobbyFromMenu}><Play size={16} /> O‘YINGA KIRISH</button>
            </div>
          ) : (
            <div className="collection-grid">
              {COLLECTION_ITEMS.map((item) => {
                const owned = unlockedSkins.includes(item.name);
                return (
                  <div key={item.id} className="collection-item">
                    <b>{item.name}</b>
                    <span>+{item.xpGain} XP {item.lvlGain > 0 ? `• +${item.lvlGain} LVL` : ''} • {owned ? 'Olingan' : 'Qulflangan'}</span>
                    <button className="act-btn" onClick={() => claimCollectionItem(item)}>
                      {owned ? 'Yana XP olish' : 'Sovg‘ani olish'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="game-wrapper">
      <div className="hud-top">
        <div className="hud-group">
          <div className="logo-badge"><Crosshair size={14} /> LVL {playerLevel}</div>
          <div className="stat-pill bag"><Backpack size={13} /> Lv.{bagLevel}</div>
          <button className={`icon-btn ${allyMode === 'follow' ? 'mic-on' : ''}`} onClick={() => setAllyMode((m) => (m === 'follow' ? 'roam' : 'follow'))}><Radio size={13} /> {allyMode === 'follow' ? 'MEN BILAN' : 'O‘ZI YURSIN'}</button>
          <button className={`icon-btn ${aimZoom ? 'mic-on' : ''}`} onClick={() => setAimZoom((v) => !v)}><ZoomIn size={13} /> ZOOM</button>
          <button className={`icon-btn ${micOn ? 'mic-on' : ''}`} onClick={() => setMicOn((v) => !v)}>{micOn ? <Mic size={13} /> : <MicOff size={13} />} MIC</button>
          <button className="icon-btn" onClick={() => setShowChatWheel(true)}><MessageSquare size={13} /> CHAT</button>
          <button className="icon-btn" onClick={() => setShowSettings(true)}><Settings size={13} /> SOZLAMALAR</button>
        </div>
        <div className="hud-group">
          {phase === 'lobby' && <div className="stat-pill lobby">LOBBY {lobbySec}s</div>}
          {phase === 'plane' && <div className="stat-pill lobby">SAMOLYOT {planePass}/{MAX_PLANE_PASSES}</div>}
          <div className="stat-pill alive"><Users size={13} /> {aliveCount}/100</div>
          <div className="stat-pill kills"><Skull size={13} /> {kills}</div>
          {phase === 'playing' && <div className="stat-pill zone"><Shield size={13} /> {zoneLabel} ({zoneRadius}m)</div>}
        </div>
      </div>

      {(phase === 'playing' || phase === 'parachute') && (
        <div className="squad-panel">
          <div className="squad-member"><div className="squad-name"><span>1. SIZ ({kills}K)</span><span>{hp} HP</span></div><div className="squad-hp"><div className="squad-hp-fill" style={{ width: `${hp}%` }} /></div></div>
          {squadStatus.map((m) => (
            <div key={m.id} className={`squad-member ${!m.alive ? 'dead' : m.knocked ? 'knocked' : ''}`}>
              <div className="squad-name"><span>{m.badgeNum}. {m.name} ({m.kills}K)</span><span>{!m.alive ? 'OUT' : m.hp}</span></div>
              <div className="squad-hp"><div className="squad-hp-fill" style={{ width: `${m.hp}%` }} /></div>
              {m.alive && m.knocked && (
                <button className="recall-mini-btn" onClick={() => giveHealToAlly(m.id)}>+ HELP JON BERISH</button>
              )}
              {!m.alive && <button className="recall-mini-btn" onClick={() => recallTeammate(m.id)}><Megaphone size={11} /> RECALL</button>}
            </div>
          ))}
        </div>
      )}

      {phase !== 'lobby' && settings.showMinimap && (
        <div className="minimap-box" onClick={() => setShowBigMap(true)}><canvas ref={minimapRef} width={146} height={146} /></div>
      )}

      {phase === 'plane' && (
        <div className="plane-banner"><h3><Plane size={15} /> C-130 ({planePass}/{MAX_PLANE_PASSES})</h3><button className="drop-btn" onClick={jumpFromPlane}><ArrowDownToLine size={14} /> TUSHISH (F)</button></div>
      )}

      {nearbyHealAlly && phase === 'playing' && (
        <button className="plus-heal-btn" onClick={() => giveHealToAlly(nearbyHealAlly.id)}>
          <Plus size={18} /> {nearbyHealAlly.badgeNum}. {nearbyHealAlly.name} ({nearbyHealAlly.hp} HP)
        </button>
      )}

      {isHealing && <div className="heal-overlay"><div className="heal-text"><Plus size={13} /> {healProgress}%</div><div className="heal-bar"><div className="heal-fill" style={{ width: `${healProgress}%` }} /></div></div>}
      {isReviving && <div className="heal-overlay revive"><div className="heal-text"><HeartHandshake size={13} /> {reviveProgress}%</div><div className="heal-bar"><div className="heal-fill" style={{ width: `${reviveProgress}%` }} /></div></div>}
      {toast && <div className="secret-toast">{toast}</div>}

      {showChatWheel && (
        <div className="chat-wheel-backdrop" onClick={() => setShowChatWheel(false)}>
          <div className="chat-wheel" onClick={(e) => e.stopPropagation()}>
            <button className="wheel-center" onClick={() => setShowChatWheel(false)}><X size={18} /></button>
            {QUICK_CHATS.map((c, idx) => { const Icon = c.Icon; return <button key={c.id} className={`wheel-item pos-${idx}`} onClick={() => sendQuickChat(c)}><Icon size={13} /> {c.label}</button>; })}
          </div>
        </div>
      )}

      <div className="canvas-container">
        <canvas ref={canvasRef} onContextMenu={(e) => { e.preventDefault(); setAimZoom((v) => !v); }} onMouseMove={(e) => { const r = canvasRef.current.getBoundingClientRect(); stateRef.current.mouse.x = e.clientX - r.left; stateRef.current.mouse.y = e.clientY - r.top; }} onMouseDown={(e) => { if (e.button === 0) stateRef.current.mouse.down = true; }} onMouseUp={(e) => { if (e.button === 0) stateRef.current.mouse.down = false; }} />
      </div>

      {showBigMap && (
        <div className="bigmap-modal" onClick={() => setShowBigMap(false)}>
          <div className="bigmap-frame" onClick={(e) => e.stopPropagation()}><canvas ref={bigmapRef} width={460} height={460} style={{ width: 'min(88vw, 460px)', height: 'min(88vw, 460px)' }} /></div>
          <button className="secondary-btn" onClick={() => setShowBigMap(false)}>YOPISH (M)</button>
        </div>
      )}

      {phase === 'playing' && (
        <div className="hud-bottom-bar">
          <div className="weapon-switch">{['akm', 'm416', 'awm'].map((k) => <button key={k} className={`wpn-btn ${weaponKey === k ? 'active' : ''}`} onClick={() => switchWeapon(k)}>{k.toUpperCase()}</button>)}</div>
          {soloLastMan && <button className="act-btn" onClick={triggerPortalExit}>PORTAL [H]</button>}
          <button className="act-btn" onClick={interactDoor}><DoorOpen size={12} /> {playerFloor === 0 ? 'B' : playerFloor === 1 ? 'TOM' : 'CHIQ'}</button>
          <button className="act-btn car" onClick={toggleCar}><Car size={12} /> G</button>
          <button className="med-badge" onClick={applyMedkit}><Plus size={12} /> {medkits}</button>
          <button className="act-btn nade" onClick={throwGrenade}><Bomb size={12} /> {grenades}</button>
          <div className="hp-wrap"><div className="hp-fill" style={{ width: `${hp}%`, background: '#22c55e' }} /></div>
          <span className="ammo-text">{reloading ? '...' : `${ammo}/${WEAPONS[weaponKey].mag}`}</span>
        </div>
      )}

      {(phase === 'playing' || phase === 'parachute' || phase === 'lobby') && settings.showMobileControls && (
        <div className="mobile-controls">
          <div className="dpad"><div className="ctrl-btn empty" /><button className="ctrl-btn" {...bindKey('KeyW')}><ChevronUp size={18} /></button><div className="ctrl-btn empty" /><button className="ctrl-btn" {...bindKey('KeyA')}><ChevronLeft size={18} /></button><button className="ctrl-btn" {...bindKey('KeyS')}><ChevronDown size={18} /></button><button className="ctrl-btn" {...bindKey('KeyD')}><ChevronRight size={18} /></button></div>
          {phase === 'playing' && (
            <div className="action-pad">
              <div className="action-row">
                {soloLastMan && <button className="act-btn" onClick={triggerPortalExit}>H</button>}
                <button className="act-btn" onClick={interactDoor}>B</button>
                <button className="act-btn revive" onClick={startRevive}>E</button>
                <button className="act-btn car" onClick={toggleCar}>G</button>
                <button className="act-btn nade" onClick={throwGrenade}>Q</button>
              </div>
              <div className="action-row"><button className="act-btn med" onClick={applyMedkit}>F</button><button className={`act-btn ${stance === 'crouch' ? 'active' : ''}`} onClick={() => toggleStance('crouch')}>C</button><button className={`act-btn ${stance === 'prone' ? 'active' : ''}`} onClick={() => toggleStance('prone')}>Z</button></div>
              <div className="action-row" style={{ alignItems: 'center' }}><button className="act-btn" onClick={triggerJump}><ArrowUp size={14} /></button><button className="fire-btn" {...bindFire}><Crosshair size={22} /></button></div>
            </div>
          )}
        </div>
      )}

      {showSettings && (
        <div className="modal-backdrop">
          <div className="settings-card" style={{ maxWidth: 820, width: '94vw', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="settings-header"><h2><Settings size={20} /> SOZLAMALAR</h2><button className="icon-btn" onClick={() => setShowSettings(false)}><X size={15} /></button></div>
            <div className="settings-tabs">
              {[['audio', 'AUDIO'], ['gameplay', 'BOTLAR'], ['graphics', 'GRAFIKA']].map(([id, label]) => (
                <button key={id} className={`wpn-btn ${settingsTab === id ? 'active' : ''}`} onClick={() => setSettingsTab(id)}>{label}</button>
              ))}
            </div>
            {settingsTab === 'audio' && (
              <div className="settings-grid">
                <div className="setting-row"><div className="setting-info"><b>Ovoz</b></div><button className={`toggle-btn ${settings.sound ? 'on' : ''}`} onClick={() => setSettings((p) => ({ ...p, sound: !p.sound }))}>{settings.sound ? 'ON' : 'OFF'}</button></div>
                <div className="setting-row"><div className="setting-info"><b><Volume2 size={13} style={{ display: 'inline' }} /> Master Vol ({Math.round(settings.masterVol * 100)}%)</b></div><input type="range" min="0.1" max="1.4" step="0.05" value={settings.masterVol} onChange={(e) => setSettings((p) => ({ ...p, masterVol: Number(e.target.value) }))} /></div>
                <div className="setting-row"><div className="setting-info"><b>Voice Chat</b></div><button className={`toggle-btn ${settings.voiceChat ? 'on' : ''}`} onClick={() => setSettings((p) => ({ ...p, voiceChat: !p.voiceChat }))}>{settings.voiceChat ? 'ON' : 'OFF'}</button></div>
                <div className="setting-row"><div className="setting-info"><b>Voice Ovoz ({Math.round(settings.voiceVol * 100)}%)</b></div><input type="range" min="0.2" max="1" step="0.05" value={settings.voiceVol} onChange={(e) => setSettings((p) => ({ ...p, voiceVol: Number(e.target.value) }))} /></div>
                <div className="setting-row"><div className="setting-info"><b>Voice Tezlik ({settings.voiceRate.toFixed(2)}x)</b></div><input type="range" min="0.7" max="1.5" step="0.05" value={settings.voiceRate} onChange={(e) => setSettings((p) => ({ ...p, voiceRate: Number(e.target.value) }))} /></div>
                <div className="setting-row"><div className="setting-info"><b>Footsteps</b></div><button className={`toggle-btn ${settings.footsteps ? 'on' : ''}`} onClick={() => setSettings((p) => ({ ...p, footsteps: !p.footsteps }))}>{settings.footsteps ? 'ON' : 'OFF'}</button></div>
              </div>
            )}
            {settingsTab === 'gameplay' && (
              <div className="settings-grid">
                <div className="setting-row"><div className="setting-info"><b>Qiyinlik</b></div><select value={settings.difficulty} onChange={(e) => setSettings((p) => ({ ...p, difficulty: e.target.value }))}><option value="easy">Oson</option><option value="normal">O‘rta</option><option value="hard">Qiyin</option></select></div>
                <div className="setting-row"><div className="setting-info"><b>Auto Aim</b></div><button className={`toggle-btn ${settings.autoAim ? 'on' : ''}`} onClick={() => setSettings((p) => ({ ...p, autoAim: !p.autoAim }))}>{settings.autoAim ? 'ON' : 'OFF'}</button></div>
                <div className="setting-row"><div className="setting-info"><b>Bot Smart Action</b></div><button className={`toggle-btn ${settings.botSmartAction ? 'on' : ''}`} onClick={() => setSettings((p) => ({ ...p, botSmartAction: !p.botSmartAction }))}>{settings.botSmartAction ? 'ON' : 'OFF'}</button></div>
              </div>
            )}
            {settingsTab === 'graphics' && (
              <div className="settings-grid">
                <div className="setting-row"><div className="setting-info"><b>Minimap</b></div><button className={`toggle-btn ${settings.showMinimap ? 'on' : ''}`} onClick={() => setSettings((p) => ({ ...p, showMinimap: !p.showMinimap }))}>{settings.showMinimap ? 'ON' : 'OFF'}</button></div>
                <div className="setting-row"><div className="setting-info"><b>Mobile Controls</b></div><button className={`toggle-btn ${settings.showMobileControls ? 'on' : ''}`} onClick={() => setSettings((p) => ({ ...p, showMobileControls: !p.showMobileControls }))}>{settings.showMobileControls ? 'ON' : 'OFF'}</button></div>
                <div className="setting-row"><div className="setting-info"><b>High Contrast Zone</b></div><button className={`toggle-btn ${settings.highContrastZone ? 'on' : ''}`} onClick={() => setSettings((p) => ({ ...p, highContrastZone: !p.highContrastZone }))}>{settings.highContrastZone ? 'ON' : 'OFF'}</button></div>
              </div>
            )}
            <button className="primary-btn" style={{ marginTop: 16 }} onClick={() => setShowSettings(false)}>YOPISH</button>
          </div>
        </div>
      )}
    </div>
  );
}