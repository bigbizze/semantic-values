'use client';

import { useEffect, useRef, useState } from 'react';
import { adapters } from '../lib/adapters.js';
import { attempt, describe } from '../lib/attempt.js';
import { echoEncoded, echoHandle, makeHandle } from '../app/actions.js';

export function Scenario(props) {
  const { lib, scenario } = props;
  const adapter = adapters[lib];
  const [result, setResult] = useState(null);
  const [decoded] = useState(() => (scenario === 'hydrate-state' || scenario === 'hmr' ? attempt(() => adapter.decode(props.wire)) : null));
  const renders = useRef(0);
  const effectRuns = useRef(0);
  const sampleComplete = useRef(false);
  const previous = useRef(null);
  renders.current += 1;
  const perRender = scenario === 'identity-deps' ? adapter.decode(props.wire) : null;
  const [tick, setTick] = useState(0);
  const [mounted, setMounted] = useState(null);
  useEffect(() => setMounted(adapter.evaluation));

  useEffect(() => {
    if (scenario !== 'identity-deps' || sampleComplete.current) return;
    effectRuns.current += 1;
    const sameIdentity = previous.current === null ? null : previous.current === perRender;
    previous.current = perRender;
    if (tick < 3) setTick(tick + 1);
    else {
      sampleComplete.current = true;
      setResult({ lastSameIdentity: sameIdentity, effectRuns: effectRuns.current, renders: renders.current });
    }
  }, [perRender, tick]);

  useEffect(() => {
    run().then(setResult, error => setResult({ thrown: String(error) }));
    async function run() {
      const base = { clientEvaluation: adapter.evaluation, serverEvaluation: props.serverEvaluation };
      switch (scenario) {
        case 'rsc-handle':
          return { ...base, received: describe(props.handle), is: attempt(() => adapter.is(props.handle)), read: attempt(() => adapter.read(props.handle)) };
        case 'rsc-encoded': {
          const value = attempt(() => adapter.decode(props.encoded));
          return { ...base, received: describe(props.encoded), read: value.ok ? attempt(() => adapter.read(value.value)) : value };
        }
        case 'rsc-evidence':
          return { ...base, received: describe(props.evidence), is: attempt(() => adapter.isEvidence(props.evidence)), read: attempt(() => adapter.readEvidence(props.evidence)) };
        case 'hydrate-state':
          return { ...base, decoded: decoded.ok ? attempt(() => adapter.read(decoded.value)) : decoded };
        case 'client-render-key':
          return { ...base, key: attempt(() => String(adapter.decode(props.wire))), json: attempt(() => JSON.stringify({ id: adapter.decode(props.wire) })) };
        case 'server-render-key':
          return { ...base, serverKey: props.serverKey };
        case 'action-handle': {
          const value = adapter.decode(props.wire);
          return { ...base, response: await attempt(() => echoHandle(lib, value)) };
        }
        case 'action-encoded':
          return { ...base, response: await attempt(() => echoEncoded(lib, adapter.encode(adapter.decode(props.wire)))) };
        case 'action-returns-handle': {
          const returned = await attempt(() => makeHandle(lib, props.wire));
          return { ...base, returned: returned.ok ? { received: describe(returned.value), is: attempt(() => adapter.is(returned.value)) } : returned };
        }
        case 'client-evidence': {
          const evidence = await adapter.evidence('usr_00ff');
          return { ...base, is: adapter.isEvidence(evidence), json: attempt(() => JSON.stringify({ evidence })) };
        }
        case 'identity-deps':
          return null;
        default:
          return base;
      }
    }
  }, []);

  function readAfterEdit() {
    setResult({
      clientEvaluation: adapter.evaluation,
      is: attempt(() => adapter.is(decoded.value)),
      read: attempt(() => adapter.read(decoded.value)),
    });
  }

  const shown = result;
  const rendered = decoded?.ok ? attempt(() => adapter.read(decoded.value)) : decoded;
  return (
    <main>
      <p id="ssr">{JSON.stringify(rendered)}</p>
      <p id="evaluation" data-evaluation={mounted ?? ''}>{mounted}</p>
      <button id="read" onClick={readAfterEdit}>read</button>
      <pre id="result" data-done={shown ? 'yes' : undefined}>{JSON.stringify(shown)}</pre>
    </main>
  );
}
