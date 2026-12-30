// 标题画面：台灯下，两个玩具坐在停转的八音盒旁边。
import { buildMusicBox } from './ch3.js';

export default {
  id: 'title', index: 0, title: '', subtitle: '', music: 'title',
  assets: ['adjustable_wrench', 'screwdriver', 'measuring_tape_01', 'small_oil_can_01', 'lightbulb_01', 'desk_lamp_arm_01', 'pliers', 'can_rusted', 'alarm_clock_01'],
  build(game) {
    const { stage, mats, scene } = game;
    stage.setMood({
      background: '#0b0a0d', fog: ['#0d0b0d', 14, 46], hemi: ['#4a5a7a', '#1c120a', 0.5],
      sun: { color: '#ffb566', intensity: 5.5, dir: [-0.45, 1, 0.35] }, exposure: 1.05,
      bloom: { strength: 0.45, threshold: 1 }, dof: { focusRange: 4, strength: 1 }, vignette: 0.45, env: 0.55,
    });
    game.block({ pos: [0, -0.5, 0], size: [70, 1, 44], mat: 'wood' });
    game.prop('desk_lamp_arm_01', { pos: [-9, 0, -9], rot: [0, 0.6, 0], collider: 'none' });
    game.prop('small_oil_can_01', { pos: [7.5, 0, -7], rot: [0, -0.7, 0], collider: 'none' });
    game.prop('can_rusted', { pos: [10.5, 0, -3.5], collider: 'none' });
    game.prop('adjustable_wrench', { pos: [5.5, 0, 2.6], rot: [Math.PI / 2, 0, 0.9], collider: 'none' });
    game.prop('screwdriver', { pos: [-6.5, 0, 3], rot: [Math.PI / 2, 0, -1.1], collider: 'none' });
    game.prop('measuring_tape_01', { pos: [-5.4, 0, -2.6], rot: [0, 0.8, 0], collider: 'none' });
    game.prop('alarm_clock_01', { pos: [3.9, 0, -9.5], rot: [0, -0.4, 0], collider: 'none' });
    game.prop('lightbulb_01', { pos: [3.4, 0, 0.8], rot: [0, 0.4, 1.35], collider: 'none' });

    // 八音盒，前面垫一本合上的书给两个玩具坐
    const box = buildMusicBox(game, (name, over) => mats.get(name, over), { title: true });
    box.root.position.set(0, 0.25, -2.9);
    game.add({ update: (dt, t) => { box.update(dt, t); box.turn(dt * 0.25); } });
    game.titleWind = () => { box.play(); game.fx.burst([0, 2.6, -2.4], '#ffd27a', 40); };
    game.block({ pos: [0, 0.32, 0.75], size: [6.2, 0.5, 2.5], mat: 'paper', round: 0.03 });
    for (const y of [0.05, 0.6]) game.block({ pos: [0, y, 0.8], size: [6.5, 0.1, 2.8], mat: 'leather', round: 0.04 });
    stage.addLight({ type: 'point', pos: [-3.5, 4.5, 4.5], color: '#ffc58a', intensity: 45, distance: 16 });

    game.checkpoint({ pos: [0, 0, 0], spawns: [[-1.75, 0.65, 1.0], [1.75, 0.65, 1.0]], killY: -50 });
    game.setPath([[0, 0, 6], [0, 0, -10]]);
    game.fx.motes({ center: [0, 4, 0], size: [18, 8, 14], count: 160, color: '#ffd9a0' });
    game.onTitle = () => {
      const [a, b] = game.players;
      a.teleport([-1.75, 0.65, 1.0]); b.teleport([1.75, 0.65, 1.0]);
      a.yaw = 0.25; b.yaw = -0.25;
      a.pose('sit'); b.pose('sit');
    };
    game.titleCamera = (t, cam) => {
      const a = Math.sin(t * 0.09) * 0.32;
      cam.position.set(Math.sin(a) * 10.6 + 2.2, 3.3 + Math.sin(t * 0.13) * 0.35, Math.cos(a) * 10.6 + 0.6);
      cam.fov = 38; cam.updateProjectionMatrix();
      cam.lookAt(2.2, 1.9, -0.6); cam.userData.focus = 10.4; cam.updateMatrixWorld();
    };
  },
};
