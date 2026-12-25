import type { Meta, StoryObj } from '@storybook/html';
import { MODEL_NAMES, modelLineup, modelStory } from './modelStory';
import { MANIFEST, measure } from './prefabs';

// One story per exported custom model, each rendered on the game's water so the
// height relative to the waterline is visible. Every placement goes through
// client/prefabs.ts, which reads client/models.manifest.json, so a story and the
// game can never disagree about a model's size, floor height or centring. Built
// from MODEL_NAMES, so a new export appears automatically.

const meta: Meta = {
  title: 'Models/On water',
  parameters: { layout: 'fullscreen' },
};
export default meta;
type Story = StoryObj;

export const All: Story = {
  name: 'All buildings',
  render: () => modelLineup(MODEL_NAMES.filter((n) => !/^(awang|gangway|pole)/.test(n)), 20),
};

const make = (name: string, bridge = false): Story => ({
  name: `${name} (with boat)`,
  render: () => modelStory(name, { boat: true, bridge }),
});

export const house_a: Story = make('house_a', true);
export const house_b: Story = make('house_b', true);
export const house_c: Story = make('house_c', true);
export const house_d: Story = make('house_d', true);
export const house_e: Story = make('house_e', true);
export const house_f: Story = make('house_f', true);
export const house_g: Story = make('house_g', true);
export const house_h: Story = make('house_h', true);
export const pondok: Story = make('pondok');
export const restaurant: Story = make('restaurant', true);
export const school: Story = make('school', true);
export const tambing: Story = make('tambing');
export const tower: Story = make('tower', true);
export const masjid: Story = make('masjid', true);
export const kedai: Story = make('kedai', true);
export const bomba: Story = make('bomba', true);
export const pole: Story = make('pole');
export const gangway: Story = make('gangway');
export const billboard: Story = make('billboard');
export const awang_b: Story = make('awang_b');
export const awang_bro: Story = make('awang_bro');
export const awang_mamat: Story = make('awang_mamat');
// One walkway piece: planks on piles with the water mains slung alongside.
export const bridge: Story = { name: 'bridge (with boat)', render: () => modelStory('bridge', { boat: true }) };

// The flyover: a concrete footbridge high over a main channel.
export const flyover_bridge: Story = {
  name: 'flyover bridge (with boat)',
  render: () => modelStory('flyover_bridge', { boat: true, orbit: { distance: 46, pitch: 0.3 } }),
};

// The arch: a timber footbridge humped over an 8 m boat lane. The deck is level with the bridge at both
// ends; the boat passes underneath.
export const arch_bridge: Story = {
  name: 'arch bridge (with boat)',
  render: () => modelStory('arch_bridge', { boat: true, orbit: { distance: 24, pitch: 0.25 } }),
};

// The prefab table: every measured model's size and floor height, before any
// placement. This is the source of truth the game and the stories both read.
export const Manifest: Story = {
  name: 'Prefab manifest',
  render: () => {
    const names = Object.keys(MANIFEST).sort();
    const rows = names
      .map((name) => {
        const m = measure(name);
        const size = [m.max[0] - m.min[0], m.top - m.foot, m.max[2] - m.min[2]];
        const deck = m.deck == null ? '—' : m.deck.toFixed(2);
        return `<tr>
          <td>${name}</td>
          <td>${m.foot.toFixed(2)}</td>
          <td>${m.top.toFixed(2)}</td>
          <td>${deck}</td>
          <td>${size.map((v) => v.toFixed(2)).join(' × ')}</td>
        </tr>`;
      })
      .join('');
    const host = document.createElement('div');
    host.style.cssText = 'padding:16px;font:13px/1.6 ui-monospace,monospace;background:#111;color:#eef';
    host.innerHTML = `<table style="border-collapse:collapse">
      <caption style="text-align:left;padding-bottom:8px">
        Measured in model units (glTF +Y up). Deck is the walkable floor height.
      </caption>
      <thead><tr>
        <th style="text-align:left">model</th><th>foot</th><th>top</th><th>deck</th><th>size (x × y × z)</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
    host.querySelectorAll('th,td').forEach((c) => {
      (c as HTMLElement).style.cssText = 'padding:2px 12px;text-align:right;white-space:nowrap';
    });
    return host;
  },
};
