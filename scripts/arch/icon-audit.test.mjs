// Tests of the icon-only audit (icon-audit.mjs): what counts as icon-only and how a control is named.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditFile } from './icon-audit.mjs';

const run = (jsx) => auditFile('src/x.tsx', `export const X = () => (${jsx});`);

test('an icon-only button with no name is found, with its icon', () => {
  const [r] = run('<button onClick={f}><GearIcon size={16} /></button>');
  assert.equal(r.how, 'none');
  assert.deepEqual(r.icons, ['Gear']);
});

test('aria-label, title, a spread and a required-label wrapper each name a control', () => {
  assert.equal(run('<button aria-label="Close"><XIcon /></button>')[0].how, 'aria-label');
  assert.equal(run('<button aria-label="Close"><XIcon /></button>')[0].name, 'Close');
  assert.equal(run('<button title="Close"><XIcon /></button>')[0].how, 'title');
  assert.equal(run('<button {...p}><XIcon /></button>')[0].how, 'spread');
  assert.equal(
    run('<DockButton label="Scenes" onClick={f}><SparkleIcon /></DockButton>')[0].how,
    'label',
  );
});

test('a data-tip is a tooltip, not a name', () => {
  const [r] = run('<button data-tip="Share"><ExportIcon /></button>');
  assert.equal(r.how, 'none');
  assert.equal(r.tip, 'Share');
});

test('a control with visible text or a dynamic expression is not icon-only', () => {
  assert.equal(run('<button><XIcon /> Close</button>').length, 0);
  assert.equal(run('<button><XIcon />{label}</button>').length, 0);
  assert.equal(run('<button>Close</button>').length, 0);
});

test('a glyph such as a cross is icon-only, a conditional of two icons too', () => {
  assert.equal(run('<button>\u00d7</button>').length, 1);
  assert.equal(run('<button>{on ? <EyeIcon /> : <EyeSlashIcon />}</button>').length, 1);
  assert.equal(run('<button>{on ? <EyeIcon /> : label}</button>').length, 0);
});

test('role=button and links count, a plain div does not', () => {
  assert.equal(run('<div role="button"><PlusIcon /></div>').length, 1);
  assert.equal(run('<a href="/x"><HouseIcon /></a>').length, 1);
  assert.equal(run('<div><PlusIcon /></div>').length, 0);
});
