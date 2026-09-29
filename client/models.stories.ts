import type { Meta, StoryObj } from '@storybook/html';
import { MODEL_NAMES, modelLineup, modelStory } from './modelStory';

// One story per exported custom model, each rendered on the game's water so the
// height relative to the waterline is visible (the keel sits at y=0, the
// waterline). Built from MODEL_NAMES, so a new export appears automatically.

const meta: Meta = {
  title: 'Models/On water',
  parameters: { layout: 'fullscreen' },
};
export default meta;
type Story = StoryObj;

export const All: Story = {
  name: 'All buildings',
  render: () => modelLineup(MODEL_NAMES.filter((n) => !n.startsWith('pier_')), 20),
};

const make = (name: string): Story => ({
  name: `${name} (with boat)`,
  render: () => modelStory(name, { boat: true }),
});

export const house_a: Story = make('house_a');
export const house_b: Story = make('house_b');
export const house_c: Story = make('house_c');
export const house_d: Story = make('house_d');
export const house_e: Story = make('house_e');
export const house_f: Story = make('house_f');
export const house_g: Story = make('house_g');
export const house_h: Story = make('house_h');
export const pondok: Story = make('pondok');
export const restaurant: Story = make('restaurant');
export const school: Story = make('school');
export const tambing: Story = make('tambing');
export const tower: Story = make('tower');
export const billboard: Story = make('billboard');
export const awang_b: Story = make('awang_b');
export const awang_bro: Story = make('awang_bro');
export const awang_mamat: Story = make('awang_mamat');
export const pier_ramp: Story = make('pier_ramp');
export const pier_rail: Story = make('pier_rail');
export const pier_pillar_a: Story = make('pier_pillar_a');
export const pier_pillar_b: Story = make('pier_pillar_b');
export const pier_shield: Story = make('pier_shield');