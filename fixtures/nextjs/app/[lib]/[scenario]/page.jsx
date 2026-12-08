import { adapters, wire } from '../../../lib/adapters.js';
import { attempt } from '../../../lib/attempt.js';
import { Scenario } from '../../../components/scenarios.jsx';

export const dynamic = 'force-dynamic';

export default async function Page({ params }) {
  const { lib, scenario } = await params;
  const adapter = adapters[lib];
  const props = { lib, scenario, wire, serverEvaluation: adapter.evaluation };
  if (scenario === 'rsc-handle') props.handle = adapter.decode(wire);
  if (scenario === 'rsc-encoded') props.encoded = adapter.encode(adapter.decode(wire));
  if (scenario === 'rsc-evidence') props.evidence = await adapter.evidence('usr_00ff');
  if (scenario === 'server-render-key') props.serverKey = attempt(() => String(adapter.decode(wire)));
  return <Scenario {...props} />;
}
