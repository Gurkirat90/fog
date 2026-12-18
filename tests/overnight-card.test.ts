import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { scenarios } from '../fixtures/scenarios.js';
import { evaluate } from '../domain/decision.js';
import { Assessment } from '../web/Assessment.js';

test('overnight backup shows NDLS boarding date as well as the origin operating date',()=>{
  const scenario=scenarios.find(s=>s.id==='midnight-exactly-reachable')!;
  const html=renderToStaticMarkup(createElement(Assessment,{d:evaluate(scenario.input)}));
  assert.match(html, /Check the 00:03 service on 19 December 2026/);
  assert.match(html, /Origin service date<\/dt><dd>2026-12-18/);
  assert.match(html, /Departure at NDLS<\/dt><dd>19 December 2026 · 00:03 IST/);
  assert.match(html, /Backup train<\/dt><dd>Train C/);
});
