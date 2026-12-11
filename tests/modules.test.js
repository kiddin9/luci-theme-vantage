'use strict';
/* Modular architecture contract: verifies that the extracted native LuCI
   vantage.* modules load under real LuCI's prototype-based baseclass.extend()
   model, expose plain .methods maps without key collisions, and compose cleanly
   into view/vantage/overview.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, RES } = require('./luci-stub');

const FEATURE_MODULES = [ 'vantage.grid', 'vantage.hero', 'vantage.chart', 'vantage.clients', 'vantage.drawer' ];

test('extracted modules: baseclass prototype model, plain .methods maps, zero method-name collisions', () => {
	const kit = load('vantage.kit');
	assert.equal(Object.keys(kit).length, 0, 'baseclass.extend() puts exports on prototype, matching real LuCI');
	assert.equal(typeof kit.icon, 'function');
	assert.equal(typeof kit.patch, 'function');

	const seen = new Map();
	for (const modName of FEATURE_MODULES) {
		const mod = load(modName);
		assert.equal(Object.keys(mod).length, 0, `${modName}: prototype-inherited instance as in LuCI`);
		assert.ok(mod.methods && typeof mod.methods === 'object', `${modName}: exposes plain .methods object`);
		const keys = Object.keys(mod.methods);
		assert.ok(keys.length >= 10, `${modName}: non-trivial method set (${keys.length})`);
		for (const k of keys) {
			assert.equal(typeof mod.methods[k], 'function', `${modName}.${k} is a function`);
			assert.ok(!seen.has(k), `method name collision: ${k} in both ${seen.get(k)} and ${modName}`);
			seen.set(k, modName);
		}
	}

	/* Verify overview.js mixes every feature module method onto its view spec with no collisions */
	const src = fs.readFileSync(path.join(RES, 'view/vantage/overview.js'), 'utf8');
	const stubs = {
		view: { extend: p => p },
		rpc: { declare: () => () => Promise.resolve(null) },
		poll: { active: () => true },
		ui: { menu: { load: () => Promise.resolve(null) } },
		dom: {}
	};
	const params = [], values = [];
	for (const m of src.matchAll(/^'require ([\w.-]+)(?: as (\w+))?';$/gm)) {
		params.push(m[2] || m[1]);
		values.push(Object.prototype.hasOwnProperty.call(stubs, m[1]) ? stubs[m[1]] : load(m[1]));
	}
	const view = new Function(...params, src)(...values);
	for (const [ k, modName ] of seen) {
		assert.equal(view[k], load(modName).methods[k], `overview.js exposes ${modName}.methods.${k}`);
	}
	/* And ensure overview.js itself defines none of the extracted method names directly */
	for (const [ k, modName ] of seen) {
		const re = new RegExp(`^\\t${k}:\\s*function`, 'm');
		assert.doesNotMatch(src, re, `overview.js must not duplicate ${modName}.methods.${k}`);
	}
});
