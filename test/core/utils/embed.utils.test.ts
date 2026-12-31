import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import { inEmbed, parseEmbed, roomIdByName } from '@/core/utils/embed.utils';

test('embed mode needs an explicit embed=1', () => {
  assert.equal(parseEmbed('').embed, false);
  assert.equal(parseEmbed('?kiosk=1').embed, false);
  assert.equal(parseEmbed('?embed=10').embed, false);
  assert.equal(parseEmbed('?embed=0').embed, false);
  assert.equal(parseEmbed('?plan=2&embed=1').embed, true);
});

test('taps are off unless interactive=1', () => {
  assert.equal(parseEmbed('?embed=1').interactive, false);
  assert.equal(parseEmbed('?embed=1&interactive=1').interactive, true);
  assert.equal(parseEmbed('?embed=1&interactive=true').interactive, false);
});

test('view: a room name is read decoded; anything else is the whole plan', () => {
  assert.equal(parseEmbed('?embed=1&view=room:Living%20Room').room, 'Living Room');
  assert.equal(parseEmbed('?embed=1&view=room%3ALiving+Room').room, 'Living Room');
  assert.equal(parseEmbed('?embed=1&view=ROOM:Kitchen').room, 'Kitchen');
  assert.equal(parseEmbed('?embed=1&view=overview').room, null);
  assert.equal(parseEmbed('?embed=1&view=3d').room, null);
  assert.equal(parseEmbed('?embed=1&view=room:').room, null);
  assert.equal(parseEmbed(`?embed=1&view=room:${'x'.repeat(500)}`).room?.length, 80);
});

test('view: rack is the first rack, rack:<name> one by name; panel is for racks only', () => {
  assert.equal(parseEmbed('?embed=1&view=rack').rack, '');
  assert.equal(parseEmbed('?embed=1&view=RACK').rack, '');
  assert.equal(parseEmbed('?embed=1&view=rack:Wall%20Rack').rack, 'Wall Rack');
  assert.equal(parseEmbed('?embed=1&view=rack:').rack, '');
  assert.equal(parseEmbed(`?embed=1&view=rack:${'x'.repeat(500)}`).rack?.length, 80);
  assert.equal(parseEmbed('?embed=1&view=rackety').rack, null);
  assert.equal(parseEmbed('?embed=1&view=room:Hall').rack, null);
  assert.equal(parseEmbed('?embed=1').rack, null);
  assert.equal(parseEmbed('?embed=1&view=rack&panel=1').panel, true);
  assert.equal(parseEmbed('?embed=1&view=rack').panel, false);
  assert.equal(parseEmbed('?embed=1&view=3d&panel=1').panel, false);
});

test('exploded: on, off or an amount from 0 to 1', () => {
  assert.equal(parseEmbed('?embed=1').exploded, 0);
  assert.equal(parseEmbed('?embed=1&exploded=0').exploded, 0);
  assert.equal(parseEmbed('?embed=1&exploded=1').exploded, 0.6);
  assert.equal(parseEmbed('?embed=1&exploded=0.80').exploded, 0.8);
  assert.equal(parseEmbed('?embed=1&exploded=1.00').exploded, 1);
  assert.equal(parseEmbed('?embed=1&exploded=wide').exploded, 0);
  assert.equal(parseEmbed('?embed=1&exploded=9').exploded, 1);
});

test('rooms are found by name, ignoring case and outer spaces', () => {
  const rooms = [
    { id: 'a', name: 'Kitchen' },
    { id: 'b', name: ' Living Room ' },
    { id: 'c', name: 'kitchen' },
  ];
  assert.equal(roomIdByName(rooms, 'KITCHEN'), 'a', 'the first of two equal names');
  assert.equal(roomIdByName(rooms, 'living room'), 'b');
  assert.equal(roomIdByName(rooms, 'Bath'), null);
  assert.equal(roomIdByName(rooms, '  '), null);
});

afterEach(() => vi.unstubAllGlobals());

test('inEmbed follows the address of the page, and is false without a browser', () => {
  assert.equal(inEmbed(), false);
  vi.stubGlobal('location', { search: '?embed=1&view=room:Hall' });
  assert.equal(inEmbed(), true);
  vi.stubGlobal('location', { search: '?plan=2' });
  assert.equal(inEmbed(), false);
});
