// 第三批音效：加长版 18 个新关卡专用程序合成音效库。
// 纯 WebAudio 实时合成，导出 makeSfx3(h) 合并入 audio.js 的 SFX_DEFS。

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function makeSfx3(h) {
  const { toneEnv, noiseBurst, rnd } = h;

  // 辅助：创建柔和饱和曲线（用于重拳、炮击、铁闸等厚实瞬态，按需懒加载）
  let punchCurve = null;
  function getPunchCurve() {
    if (punchCurve) return punchCurve;
    const n = 512;
    punchCurve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      punchCurve[i] = Math.tanh(x * 2.1) / Math.tanh(2.1);
    }
    return punchCurve;
  }

  // 辅助：多非谐分音金属共振（用于铁皮抽屉、铁轨、铁闸门等不同厚度的金属器物）
  function metalModal(slot, out, base, ratios, amps, decs, delay = 0, triCount = 2) {
    for (let i = 0; i < ratios.length; i++) {
      const f = base * ratios[i];
      if (f > 18000) continue;
      toneEnv(slot, out, {
        type: i < triCount ? 'triangle' : 'sine',
        start: delay,
        dur: decs[i],
        f0: f,
        amp: amps[i],
        attack: 0.0015,
      });
    }
  }

  return {
    // ================================================================ 旋律演奏单音（基频严格 587.33 * p Hz）
    noteBell: { dur: 1.32, pri: 2, reverb: 0.38, play(out, slot, p) {
      // 钟琴单音：晶莹清亮的金属音条基频 + 欧拉梁非谐泛音 + 小槌清脆触音
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const f = 587.33 * p;

      // 主基频双段自然衰减（饱满起音头 + 1.24s 清澈长余音）
      const o1 = slot.src(ctx.createOscillator());
      o1.type = 'sine';
      o1.frequency.setValueAtTime(f, now);
      const g1 = slot.track(ctx.createGain());
      g1.gain.setValueAtTime(0.0001, now);
      g1.gain.linearRampToValueAtTime(0.32, now + 0.0025);
      g1.gain.exponentialRampToValueAtTime(0.14, now + 0.24);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
      o1.connect(g1); g1.connect(out);
      o1.start(now); o1.stop(now + 1.28);

      // 纯净高八度甜润泛音
      if (f * 2 <= 18000) {
        toneEnv(slot, out, { type: 'sine', dur: 0.62, f0: f * 2, amp: 0.085, attack: 0.002 });
      }
      // 钟琴标志性金属横棒泛音（2.756 倍与 5.404 倍，超上限则跳过以防走音）
      if (f * 2.756 <= 18000) {
        toneEnv(slot, out, { type: 'sine', dur: 0.34, f0: f * 2.756, amp: 0.125, attack: 0.0015 });
      }
      if (f * 5.404 <= 18000) {
        toneEnv(slot, out, { type: 'sine', dur: 0.095, f0: f * 5.404, amp: 0.052, attack: 0.001 });
      }
      // 琴槌极短清脆敲击瞬态
      noiseBurst(slot, out, {
        buf: h.white(), dur: 0.013, type: 'bandpass',
        f0: clamp(f * 3.6, 1500, 9800), Q: 4.2, amp: 0.12, attack: 0.001,
      });
    } },

    noteWood: { dur: 1.05, pri: 2, reverb: 0.32, play(out, slot, p) {
      // 木琴单音：温润玫瑰木马林巴基频共鸣管 + 拱形音板第 4 谐波 + 线槌暖木敲击
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const f = 587.33 * p;

      // 共鸣管圆润正弦基频（约 0.96s 余音）
      const o1 = slot.src(ctx.createOscillator());
      o1.type = 'sine';
      o1.frequency.setValueAtTime(f, now);
      const g1 = slot.track(ctx.createGain());
      g1.gain.setValueAtTime(0.0001, now);
      g1.gain.linearRampToValueAtTime(0.31, now + 0.003);
      g1.gain.exponentialRampToValueAtTime(0.12, now + 0.26);
      g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.98);
      o1.connect(g1); g1.connect(out);
      o1.start(now); o1.stop(now + 1.01);

      // 木质音板温暖奇次泛音层（精确同基频三角波经低通快速收拢）
      const oBody = slot.src(ctx.createOscillator());
      oBody.type = 'triangle';
      oBody.frequency.setValueAtTime(f, now);
      const lp = slot.track(ctx.createBiquadFilter());
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(clamp(f * 3.4, 600, 14000), now);
      lp.frequency.exponentialRampToValueAtTime(clamp(f * 1.25, 220, 6000), now + 0.38);
      lp.Q.value = 1.2;
      const gBody = slot.track(ctx.createGain());
      gBody.gain.setValueAtTime(0.0001, now);
      gBody.gain.linearRampToValueAtTime(0.15, now + 0.003);
      gBody.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
      oBody.connect(lp); lp.connect(gBody); gBody.connect(out);
      oBody.start(now); oBody.stop(now + 0.46);

      // 马林巴音板特征第 4 谐波与短促第 9.2 倍木槌泛音
      if (f * 4 <= 18000) {
        toneEnv(slot, out, { type: 'sine', dur: 0.16, f0: f * 4, amp: 0.135, attack: 0.0015 });
      }
      if (f * 9.2 <= 18000) {
        toneEnv(slot, out, { type: 'sine', dur: 0.024, f0: f * 9.2, amp: 0.045, attack: 0.001 });
      }
      // 木槌触板温润瞬态
      noiseBurst(slot, out, {
        buf: h.pink(), dur: 0.018, type: 'bandpass',
        f0: clamp(f * 2.4, 680, 5200), Q: 3.2, amp: 0.18, attack: 0.001,
      });
    } },

    noteString: { dur: 1.22, pri: 2, reverb: 0.34, play(out, slot, p) {
      // 拨弦单音：竖琴/鲁特琴指拨琴弦，对称双锯齿+中心三角锁定基频，动态低通模拟弦阻尼
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const f = 587.33 * p;

      const oCenter = slot.src(ctx.createOscillator());
      oCenter.type = 'triangle';
      oCenter.frequency.setValueAtTime(f, now);

      const oL = slot.src(ctx.createOscillator());
      oL.type = 'sawtooth';
      oL.frequency.setValueAtTime(f, now);
      oL.detune.setValueAtTime(-3.2, now);

      const oR = slot.src(ctx.createOscillator());
      oR.type = 'sawtooth';
      oR.frequency.setValueAtTime(f, now);
      oR.detune.setValueAtTime(3.2, now);

      const gSaw = slot.track(ctx.createGain());
      gSaw.gain.value = 0.44;

      const lp = slot.track(ctx.createBiquadFilter());
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(clamp(f * 7.2, 1400, 14500), now);
      lp.frequency.exponentialRampToValueAtTime(clamp(f * 2.5, 650, 5600), now + 0.15);
      lp.frequency.exponentialRampToValueAtTime(clamp(f * 1.28, 320, 2800), now + 1.14);
      lp.Q.value = 1.4;

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.32, now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.15, now + 0.24);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.16);

      oCenter.connect(lp);
      oL.connect(gSaw); oR.connect(gSaw); gSaw.connect(lp);
      lp.connect(env); env.connect(out);

      oCenter.start(now); oL.start(now); oR.start(now);
      oCenter.stop(now + 1.19); oL.stop(now + 1.19); oR.stop(now + 1.19);

      // 琴弦八度泛音与指尖勾弦瞬态
      if (f * 2 <= 18000) {
        toneEnv(slot, out, { type: 'sine', dur: 0.56, f0: f * 2, amp: 0.065, attack: 0.003 });
      }
      noiseBurst(slot, out, {
        buf: h.pink(), dur: 0.015, type: 'bandpass',
        f0: clamp(f * 2.9, 950, 6800), Q: 2.6, amp: 0.15, attack: 0.001,
      });
    } },

    // ================================================================ 第一章：抽屉柜 / 油漆架 / 玩具火车
    drawerOpen: { dur: 0.56, pri: 2, reverb: 0.2, play(out, slot, p) {
      // 铁皮抽屉滑出：拉手轻响 + 铁皮导轨滚珠滑行 + 限位轻顿
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.95, 1.06);

      // 起手松脱轻咔
      toneEnv(slot, out, { type: 'sine', dur: 0.065, f0: 175 * r, f1: 112 * r, amp: 0.22, attack: 0.002 });
      noiseBurst(slot, out, { buf: h.white(), dur: 0.022, type: 'bandpass', f0: 2700 * r, Q: 3.6, amp: 0.2, attack: 0.001 });

      // 铁皮滑轨滚珠摩擦主体
      const ns = slot.src(ctx.createBufferSource());
      ns.buffer = h.pink();
      const bp = slot.track(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(clamp(620 * r, 120, 12000), now + 0.015);
      bp.frequency.exponentialRampToValueAtTime(clamp(1080 * r, 160, 14000), now + 0.42);
      bp.Q.value = 2.8;

      const roll = slot.track(ctx.createGain());
      roll.gain.value = 0.3;
      const lfo = slot.src(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.value = clamp(28 * r, 10, 65);
      const lg = slot.track(ctx.createGain());
      lg.gain.value = 0.09;
      lfo.connect(lg); lg.connect(roll.gain);

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now + 0.015);
      env.gain.linearRampToValueAtTime(1.0, now + 0.06);
      env.gain.linearRampToValueAtTime(0.85, now + 0.36);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

      ns.connect(bp); bp.connect(roll); roll.connect(env); env.connect(out);
      ns.start(now + 0.015, rnd(0, 1.2), 0.46);
      lfo.start(now + 0.015); lfo.stop(now + 0.47);

      // 高频金属轨道嘶嘶声 + 拉到位铁皮轻颤
      noiseBurst(slot, out, { buf: h.white(), start: 0.02, dur: 0.4, type: 'bandpass', f0: 2450 * r, f1: 3500 * r, Q: 2.6, amp: 0.16, attack: 0.04 });
      toneEnv(slot, out, { type: 'triangle', start: 0.39, dur: 0.12, f0: 495 * r, f1: 380 * r, amp: 0.16, attack: 0.002 });
      toneEnv(slot, out, { type: 'sine', start: 0.39, dur: 0.09, f0: 1380 * r, amp: 0.08, attack: 0.002 });
    } },

    drawerShut: { dur: 0.54, pri: 2, reverb: 0.26, play(out, slot, p) {
      // 铁皮抽屉撞上：短滑推进 + 铁柜框闷哐撞击 + 盒内小零件余颤
      const r = p * rnd(0.95, 1.06);
      noiseBurst(slot, out, { buf: h.pink(), dur: 0.11, type: 'bandpass', f0: 1180 * r, f1: 560 * r, Q: 2.2, amp: 0.22, attack: 0.015 });

      const hit = 0.09;
      toneEnv(slot, out, { type: 'sine', start: hit, dur: 0.23, f0: 162 * r, f1: 48 * r, amp: 0.46, attack: 0.002 });
      noiseBurst(slot, out, { buf: h.white(), start: hit, dur: 0.032, type: 'highpass', f0: 2100, Q: 1.0, amp: 0.34, attack: 0.001 });
      metalModal(slot, out, 415 * r, [1.0, 1.49, 2.16, 3.08], [0.2, 0.14, 0.1, 0.06], [0.34, 0.25, 0.17, 0.1], hit, 2);

      // 抽屉内螺丝零件轻晃叮当
      for (let i = 0; i < 2; i++) {
        const st = hit + 0.055 + i * 0.048 + rnd(0, 0.015);
        toneEnv(slot, out, { type: 'sine', start: st, dur: 0.075, f0: rnd(2300, 3400) * r, amp: 0.075, attack: 0.001 });
      }
    } },

    paintPour: { dur: 0.7, pri: 2, reverb: 0.18, play(out, slot, p) {
      // 油漆黏稠地流：浓稠低中频涌流 + 多声粘滞“咕嘟”气泡
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.93, 1.07);

      const ns = slot.src(ctx.createBufferSource());
      ns.buffer = h.pink();
      ns.loop = true;
      const bp = slot.track(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(clamp(380 * r, 90, 6000), now);
      bp.frequency.exponentialRampToValueAtTime(clamp(640 * r, 120, 8000), now + 0.32);
      bp.frequency.exponentialRampToValueAtTime(clamp(360 * r, 90, 6000), now + 0.64);
      bp.Q.value = 2.6;

      const lfo = slot.src(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.value = clamp(9.5 * r, 4, 24);
      const lg = slot.track(ctx.createGain());
      lg.gain.value = 130 * r;
      lfo.connect(lg); lg.connect(bp.frequency);

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.3, now + 0.06);
      env.gain.linearRampToValueAtTime(0.26, now + 0.48);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.66);

      ns.connect(bp); bp.connect(env); env.connect(out);
      ns.start(now, rnd(0, 1.5)); lfo.start(now);
      ns.stop(now + 0.68); lfo.stop(now + 0.68);

      // 浓稠油漆气泡“咕—嘟”滑音
      const glugs = [0.03, 0.18, 0.35, 0.5];
      for (let i = 0; i < glugs.length; i++) {
        const t0 = now + glugs[i] + rnd(0, 0.02);
        const fBase = rnd(195, 285) * r;
        const o = slot.src(ctx.createOscillator());
        o.type = 'sine';
        o.frequency.setValueAtTime(clamp(fBase * 1.12, 45, 8000), t0);
        o.frequency.exponentialRampToValueAtTime(clamp(fBase * 0.86, 45, 8000), t0 + 0.028);
        o.frequency.exponentialRampToValueAtTime(clamp(fBase * rnd(1.75, 2.05), 60, 10000), t0 + 0.105);
        const g = slot.track(ctx.createGain());
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.22 - i * 0.02, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.115);
        o.connect(g); g.connect(out);
        o.start(t0); o.stop(t0 + 0.125);
      }
    } },

    paintSplat: { dur: 0.44, pri: 2, reverb: 0.18, play(out, slot, p) {
      // 油漆拍溅：湿厚闷拍 + 宽带粘稠漆花飞溅 + 粘滞小漆泡弹落
      const r = p * rnd(0.92, 1.08);
      toneEnv(slot, out, { type: 'sine', dur: 0.12, f0: 192 * r, f1: 62 * r, amp: 0.4, attack: 0.002 });
      noiseBurst(slot, out, { buf: h.pink(), dur: 0.18, type: 'bandpass', f0: 1380 * r, f1: 390 * r, Q: 1.35, amp: 0.4, attack: 0.003 });
      noiseBurst(slot, out, { buf: h.white(), dur: 0.065, type: 'bandpass', f0: 2950 * r, f1: 1180 * r, Q: 1.7, amp: 0.24, attack: 0.002 });

      const drops = 3 + (Math.random() < 0.5 ? 1 : 0);
      for (let i = 0; i < drops; i++) {
        const st = 0.035 + i * 0.056 + rnd(0, 0.018);
        const f0 = rnd(310, 610) * r;
        toneEnv(slot, out, { type: 'sine', start: st, dur: 0.068, f0, f1: f0 * rnd(1.8, 2.15), amp: 0.16 - i * 0.022, attack: 0.003 });
      }
    } },

    trainWhistle: { dur: 0.98, pri: 3, reverb: 0.38, play(out, slot, p) {
      // 玩具火车汽笛：短—长两个音（双管大三度/四度木铜笛共鸣 + 蒸汽嘶嘶气声）
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.98, 1.03);
      const blasts = [
        [0.0, 0.25, 1.0],
        [0.31, 0.58, 0.975],
      ];
      const pipes = [
        [588, 'triangle', 0.23],
        [740, 'triangle', 0.2],
        [882, 'sawtooth', 0.065],
      ];

      for (const [st, len, endDrop] of blasts) {
        const t0 = now + st;
        const flt = slot.track(ctx.createBiquadFilter());
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(clamp(2300 * r, 400, 16000), t0);
        flt.Q.value = 1.6;

        const env = slot.track(ctx.createGain());
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(1.0, t0 + 0.026);
        env.gain.linearRampToValueAtTime(0.88, t0 + len * 0.78);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + len);

        const vib = slot.src(ctx.createOscillator());
        vib.type = 'sine';
        vib.frequency.value = 5.6;
        const vg = slot.track(ctx.createGain());
        vg.gain.value = 4.2 * r;
        vib.start(t0); vib.stop(t0 + len + 0.02);

        for (const [baseF, wave, amp] of pipes) {
          const o = slot.src(ctx.createOscillator());
          o.type = wave;
          const fTarget = clamp(baseF * r, 80, 14000);
          o.frequency.setValueAtTime(clamp(fTarget * 0.955, 80, 14000), t0);
          o.frequency.exponentialRampToValueAtTime(fTarget, t0 + 0.028);
          o.frequency.exponentialRampToValueAtTime(clamp(fTarget * endDrop, 80, 14000), t0 + len);
          vg.connect(o.frequency);
          const og = slot.track(ctx.createGain());
          og.gain.value = amp;
          o.connect(og); og.connect(flt);
          o.start(t0); o.stop(t0 + len + 0.02);
        }
        flt.connect(env); env.connect(out);

        // 伴随汽笛喷出的柔和白噪蒸汽
        noiseBurst(slot, out, {
          buf: h.white(), start: st, dur: len * 0.95, type: 'bandpass',
          f0: 2850 * r, f1: 2350 * r, Q: 2.1, amp: 0.14, attack: 0.02,
        }).s.loop = true;
      }
    } },

    trainChug: { dur: 0.28, pri: 1, reverb: 0.14, play(out, slot, p) {
      // 一下“噗嗤”：蒸汽气缸低频活塞脉冲 + 厚粉噪与亮白噪双层喷气 + 连杆轻响
      const r = p * rnd(0.93, 1.08);
      toneEnv(slot, out, { type: 'sine', dur: 0.095, f0: 136 * r, f1: 52 * r, amp: 0.3, attack: 0.004 });
      noiseBurst(slot, out, { buf: h.pink(), dur: 0.2, type: 'bandpass', f0: 720 * r, f1: 420 * r, Q: 1.45, amp: 0.38, attack: 0.012 });
      noiseBurst(slot, out, { buf: h.white(), start: 0.008, dur: 0.16, type: 'bandpass', f0: 3200 * r, f1: 1850 * r, Q: 1.6, amp: 0.22, attack: 0.008 });
      toneEnv(slot, out, { type: 'triangle', start: 0.01, dur: 0.03, f0: 1060 * r, f1: 780 * r, amp: 0.085, attack: 0.001 });
    } },

    railClank: { dur: 0.36, pri: 2, reverb: 0.22, play(out, slot, p) {
      // 铁轨接缝“咔—锵”：前后钢轮双连击 + 铁轨清亮金属泛音与枕木底震
      const r = p * rnd(0.94, 1.07);
      // 前轮短咔
      toneEnv(slot, out, { type: 'sine', dur: 0.065, f0: 165 * r, f1: 68 * r, amp: 0.26, attack: 0.0015 });
      noiseBurst(slot, out, { buf: h.white(), dur: 0.022, type: 'bandpass', f0: 2950 * r, Q: 3.0, amp: 0.24, attack: 0.001 });
      metalModal(slot, out, 740 * r, [1.0, 1.54, 2.42], [0.14, 0.1, 0.06], [0.1, 0.08, 0.05], 0, 1);

      // 后轮重锵与钢轨余鸣
      const st = 0.068;
      toneEnv(slot, out, { type: 'sine', start: st, dur: 0.11, f0: 152 * r, f1: 58 * r, amp: 0.32, attack: 0.0015 });
      noiseBurst(slot, out, { buf: h.white(), start: st, dur: 0.026, type: 'highpass', f0: 2600, Q: 1.1, amp: 0.3, attack: 0.001 });
      metalModal(slot, out, 810 * r, [1.0, 1.52, 2.38, 3.46], [0.19, 0.14, 0.1, 0.06], [0.26, 0.2, 0.14, 0.08], st, 2);
    } },

    // ================================================================ 第二章：半夜的棋盘 / 报时鸟剧场 / 木地板
    chessMove: { dur: 0.25, pri: 2, reverb: 0.22, play(out, slot, p) {
      // 木棋子落在棋盘上：极短初触 + 空心木棋盘“笃”共鸣 + 车削硬木清脆泛音
      const r = p * rnd(0.94, 1.07);
      // 底座边缘微快初触（模拟真实放棋落定的厚实质感）
      noiseBurst(slot, out, { buf: h.white(), dur: 0.012, type: 'bandpass', f0: 2100 * r, Q: 3.4, amp: 0.14, attack: 0.001 });

      const st = 0.013;
      toneEnv(slot, out, { type: 'sine', start: st, dur: 0.13, f0: 218 * r, f1: 108 * r, amp: 0.4, attack: 0.002 });
      toneEnv(slot, out, { type: 'triangle', start: st, dur: 0.062, f0: 645 * r, f1: 485 * r, amp: 0.24, attack: 0.001 });
      toneEnv(slot, out, { type: 'sine', start: st, dur: 0.028, f0: 1460 * r, amp: 0.14, attack: 0.001 });
      noiseBurst(slot, out, { buf: h.pink(), start: st, dur: 0.042, type: 'bandpass', f0: 1160 * r, Q: 2.8, amp: 0.28, attack: 0.001 });
    } },

    chessCapture: { dur: 0.56, pri: 3, reverb: 0.28, play(out, slot, p) {
      // 棋子吃子：重砸棋盘冲击 + 干硬木劈啪崩裂 + 碎木块散落弹跳
      const r = p * rnd(0.93, 1.07);
      toneEnv(slot, out, { type: 'sine', dur: 0.24, f0: 158 * r, f1: 44 * r, amp: 0.5, attack: 0.002 });
      toneEnv(slot, out, { type: 'triangle', dur: 0.1, f0: 490 * r, f1: 230 * r, amp: 0.28, attack: 0.0015 });
      noiseBurst(slot, out, { buf: h.pink(), dur: 0.12, type: 'lowpass', f0: 920 * r, f1: 240 * r, Q: 1.4, amp: 0.34, attack: 0.002 });

      // 木纤维脆裂三连爆
      for (let i = 0; i < 3; i++) {
        const st = 0.008 + i * 0.028 + rnd(0, 0.008);
        noiseBurst(slot, out, { buf: h.white(), start: st, dur: 0.034, type: 'bandpass', f0: (1950 + i * 680) * r, Q: 3.0, amp: 0.34 - i * 0.05, attack: 0.001 });
        toneEnv(slot, out, { type: 'sawtooth', start: st, dur: 0.032, f0: (920 + i * 240) * r, f1: (540 + i * 130) * r, amp: 0.14, attack: 0.001 });
      }
      // 碎木屑弹落棋盘
      for (let i = 0; i < 4; i++) {
        const st = 0.13 + i * 0.078 + rnd(0, 0.025);
        const f = rnd(760, 1680) * r;
        toneEnv(slot, out, { type: 'sine', start: st, dur: 0.042, f0: f, f1: f * 0.76, amp: 0.15 - i * 0.026, attack: 0.001 });
        noiseBurst(slot, out, { buf: h.pink(), start: st, dur: 0.024, type: 'bandpass', f0: f * 1.4, Q: 3.6, amp: 0.14 - i * 0.022, attack: 0.001 });
      }
    } },

    curtain: { dur: 0.76, pri: 2, reverb: 0.24, play(out, slot, p) {
      // 丝绒幕布滑动：厚绒布褶皱柔和唰声 + 顶杆黄铜挂环清脆滑掠
      const r = p * rnd(0.94, 1.07);
      const body = noiseBurst(slot, out, {
        buf: h.pink(), dur: 0.68, type: 'bandpass',
        f0: 380 * r, f1: 1020 * r, Q: 1.4, amp: 0.38, attack: 0.09,
      });
      body.s.loop = true;

      const sheen = noiseBurst(slot, out, {
        buf: h.white(), start: 0.03, dur: 0.58, type: 'bandpass',
        f0: 2450 * r, f1: 1550 * r, Q: 1.8, amp: 0.17, attack: 0.09,
      });
      sheen.s.loop = true;

      // 6 枚黄铜小挂环沿铁杆依次轻滑叮铃
      for (let i = 0; i < 6; i++) {
        const st = 0.055 + i * 0.078 + rnd(0, 0.018);
        const f = (3400 + i * 240 + rnd(-120, 120)) * r;
        noiseBurst(slot, out, { buf: h.white(), start: st, dur: 0.028, type: 'bandpass', f0: f, Q: 5.0, amp: 0.1, attack: 0.002 });
        if (f <= 17800) {
          toneEnv(slot, out, { type: 'sine', start: st, dur: 0.05, f0: f, amp: 0.055, attack: 0.002 });
        }
      }
    } },

    applause: { dur: 2.15, pri: 2, reverb: 0.38, play(out, slot, p) {
      // 一小群玩具鼓掌（约 2 秒）：木偶、塑料小人与毛毡玩偶错落热烈的微缩掌声群
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.96, 1.05);

      // 轻柔热闹的群体底衬层（抖动带通，烘托观众席氛围）
      const bed = slot.src(ctx.createBufferSource());
      bed.buffer = h.pink();
      bed.loop = true;
      const bp = slot.track(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(clamp(1650 * r, 300, 12000), now);
      bp.Q.value = 1.3;

      const flk = slot.track(ctx.createGain());
      flk.gain.value = 0.11;
      const lfo = slot.src(ctx.createOscillator());
      lfo.type = 'triangle';
      lfo.frequency.value = 17;
      const lg = slot.track(ctx.createGain());
      lg.gain.value = 0.055;
      lfo.connect(lg); lg.connect(flk.gain);

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(1.0, now + 0.22);
      env.gain.linearRampToValueAtTime(0.9, now + 1.42);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.02);

      bed.connect(bp); bp.connect(flk); flk.connect(env); env.connect(out);
      bed.start(now, rnd(0, 1.5)); lfo.start(now);
      bed.stop(now + 2.05); lfo.stop(now + 2.05);

      // 32 次独立小手拍击脉冲（涌起 -> 密集欢拍 -> 渐歇零星收尾）
      let t = 0.015;
      for (let i = 0; i < 32; i++) {
        if (t > 1.98) break;
        const u = t / 2.0;
        const shape = u < 0.14 ? (u / 0.14) : u < 0.72 ? 1.0 : Math.pow(1 - (u - 0.72) / 0.28, 1.4);
        const fc = rnd(1150, 3300) * r;
        const amp = rnd(0.16, 0.33) * Math.max(0.22, shape);
        noiseBurst(slot, out, {
          buf: i % 3 === 0 ? h.pink() : h.white(),
          start: t,
          dur: rnd(0.02, 0.034),
          type: 'bandpass',
          f0: fc,
          f1: fc * 0.78,
          Q: rnd(2.1, 3.8),
          amp,
          attack: 0.0015,
        });
        // 木偶小手清脆空腔点音
        if (i % 4 === 1) {
          toneEnv(slot, out, {
            type: 'sine', start: t, dur: 0.024,
            f0: rnd(720, 1180) * r, amp: amp * 0.36, attack: 0.001,
          });
        }
        const step = u < 0.72 ? rnd(0.036, 0.072) : rnd(0.068, 0.135);
        t += step;
      }
    } },

    wrongNote: { dur: 0.58, pri: 2, reverb: 0.24, play(out, slot, p) {
      // 滑稽的走调：按歪琴键杂音 + 小二度打架双簧劈叉摇晃下滑“噗嗡～”
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.95, 1.06);

      noiseBurst(slot, out, { buf: h.white(), dur: 0.028, type: 'bandpass', f0: 2350 * r, Q: 3.0, amp: 0.24, attack: 0.001 });
      toneEnv(slot, out, { type: 'sine', dur: 0.07, f0: 1180 * r, f1: 790 * r, amp: 0.12, attack: 0.001 });

      const o1 = slot.src(ctx.createOscillator());
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(clamp(355 * r, 50, 10000), now);
      o1.frequency.exponentialRampToValueAtTime(clamp(392 * r, 50, 10000), now + 0.055);
      o1.frequency.exponentialRampToValueAtTime(clamp(242 * r, 40, 10000), now + 0.5);

      const o2 = slot.src(ctx.createOscillator());
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(clamp(383 * r, 50, 10000), now);
      o2.frequency.exponentialRampToValueAtTime(clamp(418 * r, 50, 10000), now + 0.055);
      o2.frequency.exponentialRampToValueAtTime(clamp(268 * r, 40, 10000), now + 0.5);

      const wob = slot.src(ctx.createOscillator());
      wob.type = 'sine';
      wob.frequency.value = 13.5;
      const wg = slot.track(ctx.createGain());
      wg.gain.value = 14 * r;
      wob.connect(wg); wg.connect(o1.frequency);

      const bp = slot.track(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(clamp(1280 * r, 200, 12000), now);
      bp.frequency.exponentialRampToValueAtTime(clamp(540 * r, 120, 8000), now + 0.5);
      bp.Q.value = 2.6;

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.38, now + 0.015);
      env.gain.linearRampToValueAtTime(0.32, now + 0.24);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.53);

      o1.connect(bp); o2.connect(bp); bp.connect(env); env.connect(out);
      o1.start(now); o2.start(now); wob.start(now);
      o1.stop(now + 0.55); o2.stop(now + 0.55); wob.stop(now + 0.55);
    } },

    creak: { dur: 0.68, pri: 2, reverb: 0.22, play(out, slot, p) {
      // 木地板吱呀：老松木受压粘滑（stick-slip）低频脉冲经双木腔共振峰滤波
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.92, 1.09);

      // 木板踩下轻微沉降闷音
      toneEnv(slot, out, { type: 'sine', dur: 0.13, f0: 98 * r, f1: 54 * r, amp: 0.2, attack: 0.008 });

      const o = slot.src(ctx.createOscillator());
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(clamp(68 * r, 30, 4000), now + 0.02);
      o.frequency.exponentialRampToValueAtTime(clamp(116 * r, 35, 5000), now + 0.22);
      o.frequency.exponentialRampToValueAtTime(clamp(82 * r, 30, 4000), now + 0.41);
      o.frequency.exponentialRampToValueAtTime(clamp(108 * r, 35, 5000), now + 0.61);

      // 木纤维一卡一卡的粘滑颗粒调制
      const slip = slot.src(ctx.createOscillator());
      slip.type = 'sine';
      slip.frequency.value = clamp(21 * r, 9, 45);
      const sg = slot.track(ctx.createGain());
      sg.gain.value = 9 * r;
      slip.connect(sg); sg.connect(o.frequency);

      const f1 = slot.track(ctx.createBiquadFilter());
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(clamp(490 * r, 140, 8000), now + 0.02);
      f1.Q.value = 5.2;

      const f2 = slot.track(ctx.createBiquadFilter());
      f2.type = 'bandpass';
      f2.frequency.setValueAtTime(clamp(1180 * r, 260, 12000), now + 0.02);
      f2.Q.value = 6.8;

      const g2 = slot.track(ctx.createGain());
      g2.gain.value = 0.65;

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now + 0.02);
      env.gain.linearRampToValueAtTime(0.36, now + 0.09);
      env.gain.linearRampToValueAtTime(0.22, now + 0.34);
      env.gain.linearRampToValueAtTime(0.32, now + 0.48);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.64);

      o.connect(f1); f1.connect(env);
      o.connect(f2); f2.connect(g2); g2.connect(env);
      env.connect(out);

      o.start(now + 0.02); slip.start(now + 0.02);
      o.stop(now + 0.66); slip.stop(now + 0.66);
    } },

    // ================================================================ 第三章：潜行 / 老弹珠台 / 发条坦克
    snore: { dur: 0.94, pri: 1, reverb: 0.24, play(out, slot, p) {
      // 小铁皮哨兵打呼：前半段松动铁皮簧片呼噜吸气 + 后半段“噗咻～”轻哨吐气
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.94, 1.07);

      const o = slot.src(ctx.createOscillator());
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(clamp(66 * r, 28, 3000), now);
      o.frequency.exponentialRampToValueAtTime(clamp(94 * r, 32, 4000), now + 0.38);

      const rattle = slot.src(ctx.createOscillator());
      rattle.type = 'sine';
      rattle.frequency.value = 25;
      const rg = slot.track(ctx.createGain());
      rg.gain.value = 11 * r;
      rattle.connect(rg); rg.connect(o.frequency);

      const bpLow = slot.track(ctx.createBiquadFilter());
      bpLow.type = 'bandpass';
      bpLow.frequency.setValueAtTime(clamp(420 * r, 120, 8000), now);
      bpLow.Q.value = 3.4;

      const bpTin = slot.track(ctx.createBiquadFilter());
      bpTin.type = 'bandpass';
      bpTin.frequency.setValueAtTime(clamp(1420 * r, 300, 14000), now);
      bpTin.Q.value = 6.5;

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.32, now + 0.08);
      env.gain.linearRampToValueAtTime(0.28, now + 0.32);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

      o.connect(bpLow); bpLow.connect(env);
      o.connect(bpTin); bpTin.connect(env);
      env.connect(out);
      o.start(now); rattle.start(now);
      o.stop(now + 0.46); rattle.stop(now + 0.46);

      noiseBurst(slot, out, { buf: h.pink(), dur: 0.42, type: 'bandpass', f0: 680 * r, f1: 920 * r, Q: 2.2, amp: 0.18, attack: 0.07 });

      // 后半段铁皮鼻哨吐气“咻～”
      noiseBurst(slot, out, { buf: h.pink(), start: 0.52, dur: 0.36, type: 'bandpass', f0: 1180 * r, f1: 760 * r, Q: 2.4, amp: 0.2, attack: 0.06 });
      const w = slot.src(ctx.createOscillator());
      w.type = 'sine';
      w.frequency.setValueAtTime(clamp(620 * r, 80, 12000), now + 0.53);
      w.frequency.exponentialRampToValueAtTime(clamp(810 * r, 80, 14000), now + 0.68);
      w.frequency.exponentialRampToValueAtTime(clamp(560 * r, 80, 12000), now + 0.88);
      const wg = slot.track(ctx.createGain());
      wg.gain.setValueAtTime(0.0001, now + 0.53);
      wg.gain.linearRampToValueAtTime(0.14, now + 0.62);
      wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.89);
      w.connect(wg); wg.connect(out);
      w.start(now + 0.53); w.stop(now + 0.91);
    } },

    alert: { dur: 0.48, pri: 3, reverb: 0.28, play(out, slot, p) {
      // 被发现：短促机警上扬双音发条警报铃
      const r = p * rnd(0.98, 1.03);
      // 起跳音
      noiseBurst(slot, out, { buf: h.white(), dur: 0.02, type: 'bandpass', f0: 3400 * r, Q: 3.5, amp: 0.24, attack: 0.001 });
      toneEnv(slot, out, { type: 'triangle', dur: 0.085, f0: 880 * r, f1: 1080 * r, amp: 0.28, attack: 0.002 });
      toneEnv(slot, out, { type: 'sine', dur: 0.065, f0: clamp(880 * 2.42 * r, 80, 18000), amp: 0.12, attack: 0.001 });

      // 上扬主警铃
      const st = 0.062;
      const fHi = 1580 * r;
      toneEnv(slot, out, { type: 'sine', start: st, dur: 0.36, f0: fHi, f1: fHi * 1.11, amp: 0.34, attack: 0.002 });
      toneEnv(slot, out, { type: 'triangle', start: st, dur: 0.18, f0: fHi * 1.11, amp: 0.12, attack: 0.015 });
      if (fHi * 2.73 <= 18000) {
        toneEnv(slot, out, { type: 'sine', start: st, dur: 0.22, f0: fHi * 2.73, f1: clamp(fHi * 2.95, 80, 18000), amp: 0.15, attack: 0.001 });
      }
      // 铃锤快速两下微敲颗粒
      noiseBurst(slot, out, { buf: h.white(), start: st, dur: 0.015, type: 'highpass', f0: 4200, Q: 1.2, amp: 0.22, attack: 0.001 });
      noiseBurst(slot, out, { buf: h.white(), start: st + 0.036, dur: 0.014, type: 'highpass', f0: 4500, Q: 1.2, amp: 0.16, attack: 0.001 });
    } },

    flipper: { dur: 0.24, pri: 2, reverb: 0.15, play(out, slot, p) {
      // 弹珠台挡板电磁铁：螺线管通电顿击 + 铁芯撞限位咔哒 + 挡板甩出
      const r = p * rnd(0.95, 1.06);
      toneEnv(slot, out, { type: 'sine', dur: 0.08, f0: 198 * r, f1: 66 * r, amp: 0.44, attack: 0.0015 });
      toneEnv(slot, out, { type: 'sawtooth', dur: 0.042, f0: 112 * r, f1: 148 * r, amp: 0.16, attack: 0.002 });
      noiseBurst(slot, out, { buf: h.white(), start: 0.005, dur: 0.026, type: 'bandpass', f0: 2750 * r, Q: 2.8, amp: 0.36, attack: 0.001 });
      toneEnv(slot, out, { type: 'triangle', start: 0.008, dur: 0.07, f0: 360 * r, f1: 820 * r, amp: 0.22, attack: 0.002 });
    } },

    bumper: { dur: 0.54, pri: 2, reverb: 0.32, play(out, slot, p) {
      // 弹珠台缓冲器（叮+弹）：Q 弹橡胶圈电磁反冲 + 复古机械计分铜碗铃
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.96, 1.05);

      // “弹”：快速上拱再下沉的橡胶弹射脉冲
      const boing = slot.src(ctx.createOscillator());
      boing.type = 'sine';
      boing.frequency.setValueAtTime(clamp(140 * r, 35, 6000), now);
      boing.frequency.exponentialRampToValueAtTime(clamp(385 * r, 60, 8000), now + 0.026);
      boing.frequency.exponentialRampToValueAtTime(clamp(74 * r, 30, 4000), now + 0.16);
      const bg = slot.track(ctx.createGain());
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(0.42, now + 0.004);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      boing.connect(bg); bg.connect(out);
      boing.start(now); boing.stop(now + 0.19);

      noiseBurst(slot, out, { buf: h.pink(), dur: 0.048, type: 'bandpass', f0: 1180 * r, Q: 2.0, amp: 0.26, attack: 0.002 });

      // “叮”：0.008s 后连杆敲响复古铜碗铃
      const bellBase = 1740 * r;
      metalModal(slot, out, bellBase, [1.0, 2.03, 2.97, 4.16], [0.26, 0.14, 0.09, 0.05], [0.46, 0.3, 0.18, 0.09], 0.008, 0);
      noiseBurst(slot, out, { buf: h.white(), start: 0.008, dur: 0.014, type: 'highpass', f0: 4500, Q: 1.0, amp: 0.2, attack: 0.001 });
    } },

    pinLaunch: { dur: 0.56, pri: 2, reverb: 0.22, play(out, slot, p) {
      // 弹簧发射：撞针底座重击 + 粗螺旋钢簧回弹震颤 + 玻璃球滑槽呼啸射出
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.95, 1.06);

      toneEnv(slot, out, { type: 'sine', dur: 0.11, f0: 205 * r, f1: 64 * r, amp: 0.4, attack: 0.002 });
      noiseBurst(slot, out, { buf: h.white(), dur: 0.028, type: 'highpass', f0: 2400, Q: 1.0, amp: 0.32, attack: 0.001 });

      // 螺旋弹簧高频震颤余音
      const sp = slot.src(ctx.createOscillator());
      sp.type = 'sawtooth';
      sp.frequency.setValueAtTime(clamp(250 * r, 45, 10000), now + 0.01);
      sp.frequency.exponentialRampToValueAtTime(clamp(540 * r, 80, 12000), now + 0.12);
      sp.frequency.exponentialRampToValueAtTime(clamp(295 * r, 50, 10000), now + 0.46);

      const vib = slot.src(ctx.createOscillator());
      vib.type = 'sine';
      vib.frequency.value = 37;
      const vg = slot.track(ctx.createGain());
      vg.gain.value = 32 * r;
      vib.connect(vg); vg.connect(sp.frequency);

      const bp = slot.track(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(clamp(1320 * r, 240, 14000), now + 0.01);
      bp.Q.value = 3.4;

      const sg = slot.track(ctx.createGain());
      sg.gain.setValueAtTime(0.0001, now + 0.01);
      sg.gain.linearRampToValueAtTime(0.32, now + 0.025);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

      sp.connect(bp); bp.connect(sg); sg.connect(out);
      sp.start(now + 0.01); vib.start(now + 0.01);
      sp.stop(now + 0.5); vib.stop(now + 0.5);

      // 弹珠沿轨道加速冲出声
      noiseBurst(slot, out, { buf: h.pink(), start: 0.03, dur: 0.28, type: 'bandpass', f0: 680 * r, f1: 2950 * r, Q: 1.8, amp: 0.28, attack: 0.025 });
    } },

    jackpot: { dur: 1.3, pri: 3, reverb: 0.42, play(out, slot, p) {
      // 一串上行铃声：欢快飞驰的大调辉煌铜铃琶音 + 顶音双敲绽放
      const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98, 1760.0, 2349.32, 2349.32];
      const times = [0.0, 0.072, 0.144, 0.216, 0.288, 0.365, 0.45, 0.545];
      for (let i = 0; i < notes.length; i++) {
        const st = times[i];
        const f = clamp(notes[i] * p, 60, 17500);
        const isTop = i >= 6;
        const dur = isTop ? 0.68 : 0.34;
        const amp = isTop ? 0.27 : 0.21 + i * 0.008;
        toneEnv(slot, out, { type: 'sine', start: st, dur, f0: f, amp, attack: 0.002 });
        if (f * 2.74 <= 18000) {
          toneEnv(slot, out, { type: 'sine', start: st, dur: dur * 0.42, f0: f * 2.74, amp: amp * 0.42, attack: 0.001 });
        }
        noiseBurst(slot, out, { buf: h.white(), start: st, dur: 0.012, type: 'highpass', f0: 4400, Q: 1.0, amp: 0.14, attack: 0.001 });
      }
      // 温暖大三和弦辉光托底
      [587.33, 739.99, 880.0].forEach((fn) => {
        toneEnv(slot, out, { type: 'triangle', start: 0.22, dur: 0.92, f0: clamp(fn * p, 60, 14000), amp: 0.09, attack: 0.14 });
      });
    } },

    tankShot: { dur: 0.54, pri: 3, reverb: 0.28, play(out, slot, p) {
      // 纽扣炮（闷而有力）：软饱和厚实低频炮膛冲拳 + 低通压缩气浪 + 空心铁管与铜扣微鸣
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.94, 1.06);

      // 经轻微饱和塑形的扎实炮膛重击
      const punch = slot.src(ctx.createOscillator());
      punch.type = 'sine';
      punch.frequency.setValueAtTime(clamp(192 * r, 35, 4000), now);
      punch.frequency.exponentialRampToValueAtTime(clamp(34 * r, 22, 1000), now + 0.26);

      const body = slot.src(ctx.createOscillator());
      body.type = 'triangle';
      body.frequency.setValueAtTime(clamp(285 * r, 45, 6000), now);
      body.frequency.exponentialRampToValueAtTime(clamp(64 * r, 25, 2000), now + 0.14);
      const bg = slot.track(ctx.createGain());
      bg.gain.value = 0.55;

      const shaper = slot.track(ctx.createWaveShaper());
      shaper.curve = getPunchCurve();

      const pg = slot.track(ctx.createGain());
      pg.gain.setValueAtTime(0.0001, now);
      pg.gain.linearRampToValueAtTime(0.54, now + 0.0025);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      punch.connect(shaper);
      body.connect(bg); bg.connect(shaper);
      shaper.connect(pg); pg.connect(out);
      punch.start(now); body.start(now);
      punch.stop(now + 0.3); body.stop(now + 0.17);

      // 低通闷爆压缩空气推力 + 炮管中空铁腔共鸣 + 铜纽扣出膛脆音
      noiseBurst(slot, out, { buf: h.pink(), dur: 0.28, type: 'lowpass', f0: 960 * r, f1: 170 * r, Q: 1.6, amp: 0.46, attack: 0.003 });
      noiseBurst(slot, out, { buf: h.pink(), start: 0.006, dur: 0.14, type: 'bandpass', f0: 440 * r, f1: 310 * r, Q: 4.2, amp: 0.28, attack: 0.003 });
      toneEnv(slot, out, { type: 'sine', start: 0.01, dur: 0.095, f0: 1640 * r, f1: 1480 * r, amp: 0.09, attack: 0.0015 });
    } },

    tankTread: { dur: 0.17, pri: 1, reverb: 0.1, play(out, slot, p) {
      // 一下履带：履带板压地闷响 + 金属链销铰接“咔噜”咬合
      const r = p * rnd(0.92, 1.09);
      toneEnv(slot, out, { type: 'sine', dur: 0.075, f0: 148 * r, f1: 62 * r, amp: 0.32, attack: 0.002 });
      noiseBurst(slot, out, { buf: h.pink(), dur: 0.068, type: 'bandpass', f0: 860 * r, f1: 580 * r, Q: 2.5, amp: 0.28, attack: 0.003 });
      noiseBurst(slot, out, { buf: h.white(), start: 0.024, dur: 0.036, type: 'bandpass', f0: 2250 * r, Q: 3.4, amp: 0.22, attack: 0.001 });
      toneEnv(slot, out, { type: 'triangle', start: 0.024, dur: 0.048, f0: 640 * r, f1: 490 * r, amp: 0.14, attack: 0.0015 });
    } },

    crank: { dur: 0.16, pri: 2, reverb: 0.12, play(out, slot, p) {
      // 拧发条一格：齿面微滑擦 + 黄铜棘爪利落卡入钢齿 + 发条钢片紧绷轻鸣
      const r = p * rnd(0.95, 1.06);
      noiseBurst(slot, out, { buf: h.white(), dur: 0.016, type: 'bandpass', f0: 1950 * r, f1: 2700 * r, Q: 3.5, amp: 0.16, attack: 0.002 });
      const st = 0.015;
      noiseBurst(slot, out, { buf: h.white(), start: st, dur: 0.024, type: 'bandpass', f0: 3300 * r, Q: 4.2, amp: 0.38, attack: 0.001 });
      toneEnv(slot, out, { type: 'triangle', start: st, dur: 0.045, f0: 980 * r, f1: 690 * r, amp: 0.26, attack: 0.001 });
      toneEnv(slot, out, { type: 'sine', start: st, dur: 0.095, f0: 2240 * r, amp: 0.11, attack: 0.002 });
    } },

    // ================================================================ 第四章：蚂蚁搬家 / 冰箱里 / 洗碗机
    antChirp: { dur: 0.3, pri: 2, reverb: 0.14, play(out, slot, p) {
      // 小蚂蚁叽叽：2~3 声俏皮灵巧的高频昆虫摩擦发声“叽—叽！”
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.93, 1.1);
      const count = Math.random() < 0.5 ? 2 : 3;

      for (let i = 0; i < count; i++) {
        const t0 = now + i * 0.068 + rnd(0, 0.008);
        const fA = clamp(rnd(1950, 2550) * r, 300, 15000);
        const fB = clamp(fA * rnd(1.25, 1.48), 400, 17000);

        const o = slot.src(ctx.createOscillator());
        o.type = 'sine';
        o.frequency.setValueAtTime(fA, t0);
        o.frequency.exponentialRampToValueAtTime(fB, t0 + 0.036);
        o.frequency.exponentialRampToValueAtTime(clamp(fB * 0.88, 300, 16000), t0 + 0.052);

        // 细微几丁质齿纹颤音
        const mod = slot.src(ctx.createOscillator());
        mod.type = 'sine';
        mod.frequency.value = 58;
        const mg = slot.track(ctx.createGain());
        mg.gain.value = 65 * r;
        mod.connect(mg); mg.connect(o.frequency);

        const g = slot.track(ctx.createGain());
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.27, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.054);

        o.connect(g); g.connect(out);
        o.start(t0); mod.start(t0);
        o.stop(t0 + 0.06); mod.stop(t0 + 0.06);
      }
    } },

    antMarch: { dur: 0.34, pri: 1, reverb: 0.12, play(out, slot, p) {
      // 一小队脚步：5~6 步细密轻快、带木台共振的“哒哒哒哒”小队列步伐
      const r = p * rnd(0.93, 1.09);
      for (let i = 0; i < 6; i++) {
        const st = i * 0.048 + rnd(0, 0.007);
        const accent = i === 0 || i === 3 ? 1.15 : 0.86;
        const fc = (1750 + (i % 3) * 340 + rnd(-90, 90)) * r;
        noiseBurst(slot, out, {
          buf: h.pink(), start: st, dur: 0.022, type: 'bandpass',
          f0: fc, Q: 4.4, amp: 0.26 * accent, attack: 0.001,
        });
        toneEnv(slot, out, {
          type: 'sine', start: st, dur: 0.024,
          f0: (680 + (i % 2) * 140) * r, f1: 440 * r, amp: 0.17 * accent, attack: 0.001,
        });
      }
    } },

    freeze: { dur: 0.76, pri: 2, reverb: 0.36, play(out, slot, p) {
      // 水结冰（晶体生长的噼啪）：清冽寒气上扬玻璃泛音 + 连串细脆冰晶结晶声
      const r = p * rnd(0.95, 1.06);
      toneEnv(slot, out, { type: 'sine', dur: 0.58, f0: 1680 * r, f1: 2720 * r, amp: 0.11, attack: 0.06 });
      toneEnv(slot, out, { type: 'sine', start: 0.04, dur: 0.54, f0: 2520 * r, f1: 4080 * r, amp: 0.085, attack: 0.07 });
      noiseBurst(slot, out, { buf: h.white(), dur: 0.52, type: 'bandpass', f0: 3600 * r, f1: 6400 * r, Q: 2.6, amp: 0.16, attack: 0.045 });

      // 7 颗冰晶蔓延结晶脆响
      for (let i = 0; i < 7; i++) {
        const st = 0.018 + i * 0.074 + rnd(0, 0.025);
        const f = rnd(2600, 5600) * r;
        noiseBurst(slot, out, {
          buf: h.white(), start: st, dur: 0.022, type: 'bandpass',
          f0: clamp(f * 1.25, 1200, 16500), Q: 4.5, amp: rnd(0.22, 0.33), attack: 0.001,
        });
        if (f <= 17500) {
          toneEnv(slot, out, { type: 'sine', start: st, dur: rnd(0.055, 0.1), f0: f, amp: rnd(0.1, 0.16), attack: 0.001 });
        }
      }
    } },

    iceCrack: { dur: 0.58, pri: 3, reverb: 0.3, play(out, slot, p) {
      // 冰裂声：厚冰弯曲波色散快速下扫震响 + 主裂纹与分叉尖锐脆裂
      const r = p * rnd(0.93, 1.07);
      // 厚冰板应力释放特有的高频向低频急速色散扫频
      toneEnv(slot, out, { type: 'sine', dur: 0.19, f0: 540 * r, f1: 56 * r, amp: 0.4, attack: 0.002 });
      toneEnv(slot, out, { type: 'triangle', start: 0.06, dur: 0.15, f0: 720 * r, f1: 110 * r, amp: 0.2, attack: 0.002 });

      const cracks = [0.0, 0.082, 0.185, 0.305];
      for (let i = 0; i < cracks.length; i++) {
        const st = cracks[i] + (i > 0 ? rnd(0, 0.02) : 0);
        const w = 1 - i * 0.18;
        noiseBurst(slot, out, {
          buf: h.white(), start: st, dur: 0.044, type: 'bandpass',
          f0: (3200 + i * 520) * r, f1: 1800 * r, Q: 3.0, amp: 0.4 * w, attack: 0.001,
        });
        toneEnv(slot, out, {
          type: 'triangle', start: st, dur: 0.075,
          f0: (1650 + i * 380) * r, f1: (1250 + i * 240) * r, amp: 0.18 * w, attack: 0.001,
        });
      }
    } },

    iceSlide: { dur: 0.58, pri: 2, reverb: 0.24, play(out, slot, p) {
      // 冰面滑行：清亮霜面高频嘶滑 + 冰板滑擦中频 + 玻璃态冷光泛音
      const r = p * rnd(0.94, 1.07);
      noiseBurst(slot, out, { buf: h.white(), dur: 0.5, type: 'bandpass', f0: 2900 * r, f1: 4700 * r, Q: 2.6, amp: 0.32, attack: 0.04 });
      noiseBurst(slot, out, { buf: h.pink(), dur: 0.48, type: 'bandpass', f0: 980 * r, f1: 1580 * r, Q: 3.2, amp: 0.22, attack: 0.05 });
      toneEnv(slot, out, { type: 'sine', start: 0.03, dur: 0.44, f0: 1960 * r, f1: 2480 * r, amp: 0.075, attack: 0.06 });
    } },

    sprayArm: { dur: 0.74, pri: 2, reverb: 0.24, play(out, slot, p) {
      // 洗碗机喷淋臂扫过：旋转高压水幕由远贴脸掠过再远去的多普勒喷涌
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.94, 1.06);

      const ns = slot.src(ctx.createBufferSource());
      ns.buffer = h.pink();
      ns.loop = true;
      const bp = slot.track(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(clamp(350 * r, 80, 10000), now);
      bp.frequency.exponentialRampToValueAtTime(clamp(1520 * r, 200, 14000), now + 0.3);
      bp.frequency.exponentialRampToValueAtTime(clamp(390 * r, 80, 10000), now + 0.68);
      bp.Q.value = 1.6;

      const jetMod = slot.track(ctx.createGain());
      jetMod.gain.value = 0.36;
      const lfo = slot.src(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.value = clamp(22 * r, 8, 55);
      const lg = slot.track(ctx.createGain());
      lg.gain.value = 0.11;
      lfo.connect(lg); lg.connect(jetMod.gain);

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(1.0, now + 0.29);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.69);

      ns.connect(bp); bp.connect(jetMod); jetMod.connect(env); env.connect(out);
      ns.start(now, rnd(0, 1.5)); lfo.start(now);
      ns.stop(now + 0.71); lfo.stop(now + 0.71);

      // 近距水雾高峰嘶声 + 不锈钢喷淋管低频过水声
      noiseBurst(slot, out, { buf: h.white(), start: 0.12, dur: 0.38, type: 'bandpass', f0: 2200 * r, f1: 3800 * r, Q: 1.5, amp: 0.24, attack: 0.15 });
      toneEnv(slot, out, { type: 'triangle', start: 0.06, dur: 0.52, f0: 215 * r, f1: 185 * r, amp: 0.11, attack: 0.2 });
    } },

    // ================================================================ 第五章：折纸动物园 / 皮影戏 / 漫画格
    foldPaper: { dur: 0.36, pri: 2, reverb: 0.16, play(out, slot, p) {
      // 折纸：彩纸翻折沙沙摩挲 + 挺括折痕利落压实弹响
      const r = p * rnd(0.93, 1.08);
      noiseBurst(slot, out, { buf: h.white(), dur: 0.15, type: 'bandpass', f0: 1650 * r, f1: 2900 * r, Q: 1.8, amp: 0.26, attack: 0.014 });
      const st = 0.125;
      noiseBurst(slot, out, { buf: h.white(), start: st, dur: 0.095, type: 'bandpass', f0: 2450 * r, f1: 1220 * r, Q: 2.1, amp: 0.35, attack: 0.002 });
      noiseBurst(slot, out, { buf: h.pink(), start: st, dur: 0.08, type: 'bandpass', f0: 920 * r, Q: 2.2, amp: 0.22, attack: 0.002 });
      toneEnv(slot, out, { type: 'sine', start: st, dur: 0.075, f0: 196 * r, f1: 102 * r, amp: 0.23, attack: 0.002 });
    } },

    frogHop: { dur: 0.38, pri: 2, reverb: 0.18, play(out, slot, p) {
      // 折纸青蛙起跳：卡纸尾部折痕猛弹“啪” + Q 弹上跃滑音“嘣嗡～”
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.94, 1.08);

      noiseBurst(slot, out, { buf: h.white(), dur: 0.052, type: 'bandpass', f0: 2350 * r, f1: 1380 * r, Q: 2.2, amp: 0.32, attack: 0.002 });
      toneEnv(slot, out, { type: 'sine', dur: 0.06, f0: 172 * r, f1: 88 * r, amp: 0.25, attack: 0.002 });

      const o = slot.src(ctx.createOscillator());
      o.type = 'triangle';
      o.frequency.setValueAtTime(clamp(215 * r, 45, 8000), now + 0.012);
      o.frequency.exponentialRampToValueAtTime(clamp(590 * r, 80, 12000), now + 0.14);
      o.frequency.exponentialRampToValueAtTime(clamp(485 * r, 70, 10000), now + 0.32);

      const vib = slot.src(ctx.createOscillator());
      vib.type = 'sine';
      vib.frequency.value = 26;
      const vg = slot.track(ctx.createGain());
      vg.gain.value = 18 * r;
      vib.connect(vg); vg.connect(o.frequency);

      const g = slot.track(ctx.createGain());
      g.gain.setValueAtTime(0.0001, now + 0.012);
      g.gain.linearRampToValueAtTime(0.32, now + 0.024);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      o.connect(g); g.connect(out);
      o.start(now + 0.012); vib.start(now + 0.012);
      o.stop(now + 0.36); vib.stop(now + 0.36);
      toneEnv(slot, out, { type: 'sine', start: 0.02, dur: 0.19, f0: 430 * r, f1: 980 * r, amp: 0.12, attack: 0.01 });
    } },

    shadowPop: { dur: 0.3, pri: 2, reverb: 0.22, play(out, slot, p) {
      // 影子冒出来：灯幕柔和扑响 + 空灵俏皮的“啵！”上跳泛音
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.94, 1.08);

      const o = slot.src(ctx.createOscillator());
      o.type = 'sine';
      o.frequency.setValueAtTime(clamp(172 * r, 40, 6000), now);
      o.frequency.exponentialRampToValueAtTime(clamp(142 * r, 35, 6000), now + 0.02);
      o.frequency.exponentialRampToValueAtTime(clamp(555 * r, 70, 12000), now + 0.125);

      const g = slot.track(ctx.createGain());
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.38, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      o.connect(g); g.connect(out);
      o.start(now); o.stop(now + 0.19);

      toneEnv(slot, out, { type: 'sine', start: 0.055, dur: 0.2, f0: 830 * r, f1: 920 * r, amp: 0.13, attack: 0.01 });
      noiseBurst(slot, out, { buf: h.pink(), dur: 0.11, type: 'bandpass', f0: 720 * r, f1: 1520 * r, Q: 2.4, amp: 0.22, attack: 0.005 });
    } },

    wolfHowl: { dur: 1.5, pri: 3, reverb: 0.46, play(out, slot, p) {
      // 皮影戏里的狼嚎：“嗷——呜～～”滑音长嚎 + 双元音共振峰（A-O -> OO）收拢变形
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.95, 1.05);

      const o1 = slot.src(ctx.createOscillator());
      o1.type = 'sawtooth';
      const o2 = slot.src(ctx.createOscillator());
      o2.type = 'triangle';

      for (const [osc, mult] of [[o1, 1.0], [o2, 1.003]]) {
        osc.frequency.setValueAtTime(clamp(235 * r * mult, 55, 6000), now);
        osc.frequency.exponentialRampToValueAtTime(clamp(515 * r * mult, 80, 10000), now + 0.34);
        osc.frequency.exponentialRampToValueAtTime(clamp(545 * r * mult, 80, 10000), now + 0.86);
        osc.frequency.exponentialRampToValueAtTime(clamp(335 * r * mult, 60, 8000), now + 1.42);
      }

      const vib = slot.src(ctx.createOscillator());
      vib.type = 'sine';
      vib.frequency.value = 5.6;
      const vg = slot.track(ctx.createGain());
      vg.gain.setValueAtTime(0.5, now);
      vg.gain.linearRampToValueAtTime(11 * r, now + 0.45);
      vib.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency);

      // 元音共振峰从开口“嗷”平滑收拢至撮口“呜”
      const f1 = slot.track(ctx.createBiquadFilter());
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(clamp(760 * r, 150, 8000), now);
      f1.frequency.exponentialRampToValueAtTime(clamp(395 * r, 120, 6000), now + 0.55);
      f1.Q.value = 3.5;

      const f2 = slot.track(ctx.createBiquadFilter());
      f2.type = 'bandpass';
      f2.frequency.setValueAtTime(clamp(1320 * r, 250, 12000), now);
      f2.frequency.exponentialRampToValueAtTime(clamp(790 * r, 200, 9000), now + 0.62);
      f2.Q.value = 4.4;

      const breath = slot.src(ctx.createBufferSource());
      breath.buffer = h.pink();
      breath.loop = true;
      const bg = slot.track(ctx.createGain());
      bg.gain.value = 0.24;

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.42, now + 0.18);
      env.gain.linearRampToValueAtTime(0.38, now + 0.88);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.44);

      o1.connect(f1); o2.connect(f1);
      o1.connect(f2); o2.connect(f2);
      breath.connect(bg); bg.connect(f1); bg.connect(f2);
      f1.connect(env); f2.connect(env); env.connect(out);

      o1.start(now); o2.start(now); vib.start(now); breath.start(now, rnd(0, 1.4));
      o1.stop(now + 1.46); o2.stop(now + 1.46); vib.stop(now + 1.46); breath.stop(now + 1.46);
    } },

    comicPow: { dur: 0.58, pri: 3, reverb: 0.26, play(out, slot, p) {
      // 漫画重拳：脆亮皮拳鞭响 + 胸腔重低频冲击 + 夸张漫画“POW!”铜管冲击和弦刺
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.95, 1.06);

      // 拳击脆拍与重低频下潜
      noiseBurst(slot, out, { buf: h.white(), dur: 0.055, type: 'bandpass', f0: 2650 * r, Q: 1.35, amp: 0.44, attack: 0.001 });
      toneEnv(slot, out, { type: 'sine', dur: 0.26, f0: 185 * r, f1: 35 * r, amp: 0.54, attack: 0.002 });
      toneEnv(slot, out, { type: 'triangle', dur: 0.09, f0: 440 * r, f1: 120 * r, amp: 0.34, attack: 0.0015 });

      // 漫画感张力和弦铜管短刺（Comic Brass Hit）
      const lp = slot.track(ctx.createBiquadFilter());
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(clamp(3800 * r, 600, 16000), now + 0.012);
      lp.frequency.exponentialRampToValueAtTime(clamp(820 * r, 250, 8000), now + 0.42);
      lp.Q.value = 2.0;

      const cg = slot.track(ctx.createGain());
      cg.gain.setValueAtTime(0.0001, now + 0.012);
      cg.gain.linearRampToValueAtTime(0.11, now + 0.022);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
      lp.connect(cg); cg.connect(out);

      const chord = [293.66, 369.99, 440.0, 554.37];
      for (let i = 0; i < chord.length; i++) {
        const o = slot.src(ctx.createOscillator());
        o.type = 'sawtooth';
        const f0 = clamp(chord[i] * 1.05 * r, 60, 12000);
        const f1 = clamp(chord[i] * 0.96 * r, 55, 12000);
        o.frequency.setValueAtTime(f0, now + 0.012);
        o.frequency.exponentialRampToValueAtTime(f1, now + 0.42);
        o.detune.setValueAtTime((i % 2 ? 7 : -7), now + 0.012);
        o.connect(lp);
        o.start(now + 0.012); o.stop(now + 0.48);
      }
    } },

    eraser: { dur: 0.56, pri: 2, reverb: 0.14, play(out, slot, p) {
      // 橡皮擦来回：往—返—往三下粗纹画纸橡胶闷涩擦拭声
      const r = p * rnd(0.94, 1.07);
      const strokes = [
        [0.0, 960, 1720, 0.34],
        [0.17, 1560, 860, 0.3],
        [0.34, 1020, 1820, 0.32],
      ];
      for (let i = 0; i < strokes.length; i++) {
        const [st, fa, fb, amp] = strokes[i];
        noiseBurst(slot, out, {
          buf: h.pink(), start: st, dur: 0.155, type: 'bandpass',
          f0: fa * r, f1: fb * r, Q: 2.0, amp, attack: 0.025,
        });
        noiseBurst(slot, out, {
          buf: h.white(), start: st + 0.01, dur: 0.13, type: 'bandpass',
          f0: fa * 2.1 * r, f1: fb * 2.1 * r, Q: 2.6, amp: amp * 0.42, attack: 0.025,
        });
        // 橡胶压纸低频闷涩感与极细微吱啾声
        toneEnv(slot, out, { type: 'sine', start: st, dur: 0.13, f0: 155 * r, f1: 185 * r, amp: 0.15, attack: 0.02 });
        toneEnv(slot, out, { type: 'sine', start: st + 0.02, dur: 0.09, f0: (1950 + i * 160) * r, f1: (2280 + i * 140) * r, amp: 0.045, attack: 0.02 });
      }
    } },

    // ================================================================ 第六章：烟囱里 / 避雷针 / 雨水滑道
    ember: { dur: 0.46, pri: 1, reverb: 0.2, play(out, slot, p) {
      // 炭火噼啪：红炭爆火星清脆脉冲簇 + 温暖小股火苗轻扑
      const r = p * rnd(0.92, 1.1);
      noiseBurst(slot, out, { buf: h.pink(), dur: 0.24, type: 'lowpass', f0: 520 * r, f1: 240 * r, Q: 1.3, amp: 0.22, attack: 0.018 });

      const snaps = [0.0, rnd(0.065, 0.13), rnd(0.19, 0.29)];
      if (Math.random() < 0.6) snaps.push(rnd(0.32, 0.39));
      for (let i = 0; i < snaps.length; i++) {
        const st = snaps[i];
        const amp = i === 0 ? 0.38 : rnd(0.18, 0.3);
        const fc = rnd(2500, 5600) * r;
        noiseBurst(slot, out, {
          buf: h.white(), start: st, dur: rnd(0.014, 0.026), type: 'bandpass',
          f0: fc, Q: 2.8, amp, attack: 0.001,
        });
        toneEnv(slot, out, {
          type: 'triangle', start: st, dur: 0.024,
          f0: rnd(560, 1020) * r, f1: 310 * r, amp: amp * 0.48, attack: 0.001,
        });
      }
    } },

    whoosh: { dur: 0.84, pri: 2, reverb: 0.28, play(out, slot, p) {
      // 大股热气：烟囱低频胸腔轰鸣 + 灼热气流滚滚翻腾喷涌
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.93, 1.07);

      const ns = slot.src(ctx.createBufferSource());
      ns.buffer = h.pink();
      ns.loop = true;
      const bp = slot.track(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(clamp(320 * r, 80, 8000), now);
      bp.frequency.exponentialRampToValueAtTime(clamp(1380 * r, 180, 12000), now + 0.25);
      bp.frequency.exponentialRampToValueAtTime(clamp(460 * r, 90, 8000), now + 0.78);
      bp.Q.value = 1.55;

      const turb = slot.track(ctx.createGain());
      turb.gain.value = 0.38;
      const lfo = slot.src(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.value = 8.5;
      const lg = slot.track(ctx.createGain());
      lg.gain.value = 0.09;
      lfo.connect(lg); lg.connect(turb.gain);

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(1.0, now + 0.2);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.79);

      ns.connect(bp); bp.connect(turb); turb.connect(env); env.connect(out);
      ns.start(now, rnd(0, 1.4)); lfo.start(now);
      ns.stop(now + 0.81); lfo.stop(now + 0.81);

      // 烟囱热浪深沉低通底压
      const low = noiseBurst(slot, out, {
        buf: h.pink(), dur: 0.76, type: 'lowpass',
        f0: 480 * r, f1: 180 * r, Q: 1.4, amp: 0.34, attack: 0.12,
      });
      low.s.loop = true;
      toneEnv(slot, out, { type: 'sine', dur: 0.66, f0: 74 * r, f1: 108 * r, amp: 0.2, attack: 0.14 });
    } },

    zap: { dur: 0.4, pri: 3, reverb: 0.24, play(out, slot, p) {
      // 电弧：空气击穿脆爆 + 方波剧烈调制双锯齿撕裂跳火滋啦声
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.93, 1.08);

      noiseBurst(slot, out, { buf: h.white(), dur: 0.032, type: 'highpass', f0: 2500, Q: 1.1, amp: 0.44, attack: 0.001 });
      toneEnv(slot, out, { type: 'sawtooth', dur: 0.075, f0: 340 * r, f1: 82 * r, amp: 0.32, attack: 0.0015 });

      const o1 = slot.src(ctx.createOscillator());
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(clamp(148 * r, 40, 6000), now);
      o1.frequency.exponentialRampToValueAtTime(clamp(235 * r, 50, 8000), now + 0.16);
      o1.frequency.exponentialRampToValueAtTime(clamp(115 * r, 35, 6000), now + 0.34);

      const o2 = slot.src(ctx.createOscillator());
      o2.type = 'square';
      o2.frequency.setValueAtTime(clamp(226 * r, 50, 8000), now);

      const mod = slot.src(ctx.createOscillator());
      mod.type = 'square';
      mod.frequency.value = 62;
      const mg = slot.track(ctx.createGain());
      mg.gain.value = 95 * r;
      mod.connect(mg); mg.connect(o1.frequency); mg.connect(o2.frequency);

      const bp = slot.track(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(clamp(3400 * r, 400, 16000), now);
      bp.frequency.exponentialRampToValueAtTime(clamp(1150 * r, 250, 12000), now + 0.18);
      bp.frequency.exponentialRampToValueAtTime(clamp(4200 * r, 500, 17000), now + 0.33);
      bp.Q.value = 3.2;

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.36, now + 0.008);
      env.gain.linearRampToValueAtTime(0.28, now + 0.2);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

      o1.connect(bp); o2.connect(bp); bp.connect(env); env.connect(out);
      o1.start(now); o2.start(now); mod.start(now);
      o1.stop(now + 0.38); o2.stop(now + 0.38); mod.stop(now + 0.38);

      // 细碎跳火电火花
      for (let i = 0; i < 3; i++) {
        const st = 0.06 + i * 0.085 + rnd(0, 0.02);
        noiseBurst(slot, out, { buf: h.white(), start: st, dur: 0.022, type: 'bandpass', f0: rnd(3800, 6800), Q: 3.5, amp: 0.24, attack: 0.001 });
      }
    } },

    charge: { dur: 1.08, pri: 3, reverb: 0.28, play(out, slot, p) {
      // 蓄电上升（约 1 秒）：双线圈指数攀升啸叫 + 脉冲越转越急 + 末端电火花迸发
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p;

      const o1 = slot.src(ctx.createOscillator());
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(clamp(96 * r, 30, 8000), now);
      o1.frequency.exponentialRampToValueAtTime(clamp(540 * r, 60, 14000), now + 0.98);

      const o2 = slot.src(ctx.createOscillator());
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(clamp(288 * r, 60, 12000), now);
      o2.frequency.exponentialRampToValueAtTime(clamp(1860 * r, 120, 17500), now + 0.98);
      const g2 = slot.track(ctx.createGain());
      g2.gain.value = 0.65;

      const lp = slot.track(ctx.createBiquadFilter());
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(clamp(380 * r, 120, 12000), now);
      lp.frequency.exponentialRampToValueAtTime(clamp(4600 * r, 400, 17500), now + 0.98);
      lp.Q.value = 3.2;

      // 加速脉动 LFO（6 Hz -> 34 Hz）
      const pulse = slot.track(ctx.createGain());
      pulse.gain.value = 0.28;
      const lfo = slot.src(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(6, now);
      lfo.frequency.linearRampToValueAtTime(34, now + 0.96);
      const lg = slot.track(ctx.createGain());
      lg.gain.value = 0.12;
      lfo.connect(lg); lg.connect(pulse.gain);

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.65, now + 0.12);
      env.gain.linearRampToValueAtTime(1.1, now + 0.94);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.02);

      o1.connect(lp); o2.connect(g2); g2.connect(lp);
      lp.connect(pulse); pulse.connect(env); env.connect(out);

      o1.start(now); o2.start(now); lfo.start(now);
      o1.stop(now + 1.04); o2.stop(now + 1.04); lfo.stop(now + 1.04);

      // 后半段渐密静电火花
      for (let i = 0; i < 4; i++) {
        const st = 0.52 + i * 0.12 + rnd(0, 0.025);
        noiseBurst(slot, out, {
          buf: h.white(), start: st, dur: 0.02, type: 'highpass',
          f0: 3800, Q: 1.2, amp: 0.14 + i * 0.04, attack: 0.001,
        });
      }
    } },

    slideWater: { dur: 0.66, pri: 2, reverb: 0.24, play(out, slot, p) {
      // 水中急滑：高速劈开水槽水流的湍急涌浪 + 高频水雾飞溅 + 甩出水珠声
      const ctx = h.ctx();
      const now = ctx.currentTime;
      const r = p * rnd(0.93, 1.08);

      const ns = slot.src(ctx.createBufferSource());
      ns.buffer = h.pink();
      ns.loop = true;
      const bp = slot.track(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(clamp(520 * r, 100, 10000), now);
      bp.frequency.exponentialRampToValueAtTime(clamp(1320 * r, 200, 14000), now + 0.22);
      bp.frequency.exponentialRampToValueAtTime(clamp(720 * r, 120, 10000), now + 0.58);
      bp.Q.value = 1.55;

      const lfo = slot.src(ctx.createOscillator());
      lfo.type = 'sine';
      lfo.frequency.value = 15;
      const lg = slot.track(ctx.createGain());
      lg.gain.value = 180 * r;
      lfo.connect(lg); lg.connect(bp.frequency);

      const env = slot.track(ctx.createGain());
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.38, now + 0.045);
      env.gain.linearRampToValueAtTime(0.32, now + 0.42);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

      ns.connect(bp); bp.connect(env); env.connect(out);
      ns.start(now, rnd(0, 1.4)); lfo.start(now);
      ns.stop(now + 0.62); lfo.stop(now + 0.62);

      // 亮白噪破浪水花 + 飞溅水珠
      const spray = noiseBurst(slot, out, {
        buf: h.white(), start: 0.015, dur: 0.54, type: 'bandpass',
        f0: 2300 * r, f1: 4200 * r, Q: 1.45, amp: 0.26, attack: 0.035,
      });
      spray.s.loop = true;

      for (let i = 0; i < 3; i++) {
        const st = 0.07 + i * 0.11 + rnd(0, 0.03);
        const f0 = rnd(680, 1240) * r;
        toneEnv(slot, out, { type: 'sine', start: st, dur: 0.055, f0, f1: f0 * 1.95, amp: 0.11, attack: 0.002 });
      }
    } },

    gateClang: { dur: 0.84, pri: 3, reverb: 0.38, play(out, slot, p) {
      // 铁闸门：铁槽导引滑落 + 沉重厚铁板砸底座哐啷巨响 + 锁栓落位与深沉金属余震
      const r = p * rnd(0.94, 1.06);
      noiseBurst(slot, out, { buf: h.white(), dur: 0.085, type: 'bandpass', f0: 2250 * r, f1: 1280 * r, Q: 2.5, amp: 0.22, attack: 0.008 });

      const hit = 0.065;
      toneEnv(slot, out, { type: 'sine', start: hit, dur: 0.34, f0: 134 * r, f1: 38 * r, amp: 0.52, attack: 0.003 });
      noiseBurst(slot, out, { buf: h.white(), start: hit, dur: 0.045, type: 'highpass', f0: 1950, Q: 1.0, amp: 0.38, attack: 0.001 });
      noiseBurst(slot, out, { buf: h.pink(), start: hit, dur: 0.18, type: 'bandpass', f0: 680 * r, f1: 260 * r, Q: 1.6, amp: 0.3, attack: 0.003 });

      // 厚重铁闸门低中频金属模态共振余鸣
      metalModal(
        slot, out, 258 * r,
        [1.0, 1.44, 2.08, 2.89, 3.82, 5.05],
        [0.24, 0.19, 0.15, 0.11, 0.075, 0.045],
        [0.72, 0.58, 0.44, 0.31, 0.2, 0.12],
        hit, 3
      );

      // 铁插销落锁清脆一咔
      noiseBurst(slot, out, { buf: h.white(), start: hit + 0.095, dur: 0.022, type: 'bandpass', f0: 2850 * r, Q: 4.0, amp: 0.18, attack: 0.001 });
      toneEnv(slot, out, { type: 'triangle', start: hit + 0.095, dur: 0.08, f0: 1780 * r, amp: 0.1, attack: 0.001 });
    } },
  };
}
