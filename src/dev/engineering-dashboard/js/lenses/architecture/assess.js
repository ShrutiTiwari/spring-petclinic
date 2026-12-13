// Software architecture (pure). No architecture rules are defined, and the policy forbids
// inferring quality from component counts, so this describes the structure without judging it.

import { NOT_AVAILABLE } from '../shared.js';

const BOUNDARIES = 'catalogue.Dependency Cycles and Boundary Violations';
const INVENTORY = 'catalogue.Spring Component Inventory';
const APPLICATION = 'org.springframework.samples.petclinic.';
const DASHBOARD = `${APPLICATION}engineering.`;

const isApplication = (type) => Boolean(type) && type.startsWith(APPLICATION) && !type.startsWith(DASHBOARD);

export function assessArchitecture({ beans, mappings }) {
  const structure = beans ? applicationStructure(beans, mappings) : null;
  const direct = structure?.controllers.filter((controller) => controller.repositories.length > 0);
  return {
    provenance: 'live-runtime',
    controllers: structure?.controllers || [],
    notice: structure ? null : 'The beans endpoint could not be read, so the structure is unavailable.',
    caveats: [
      'No architecture rules are defined. Controllers that use repositories directly are a design choice here, not a violation.',
      'Bean dependencies are Spring wiring only. Package and class dependencies were not analysed.',
      'The dashboard\'s own beans and routes are left out.',
    ],
    metrics: [
      { label: 'Controllers using repositories', learn: BOUNDARIES, href: '/actuator/beans', observation: true, value: structure ? `${direct.length} / ${structure.controllers.length}` : NOT_AVAILABLE, note: 'directly, without a service' },
      { label: 'Bean dependency cycles', learn: BOUNDARIES, href: '/actuator/beans', observation: true, value: structure ? String(structure.cycles.length) : NOT_AVAILABLE, note: structure?.cycles.length ? structure.cycles[0].join(' → ') : 'between application beans' },
      { label: 'Application routes', learn: INVENTORY, href: '/actuator/mappings', observation: true, value: structure && mappings ? String(structure.routes) : NOT_AVAILABLE, note: structure ? `${structure.controllers.length} controllers` : null },
    ],
  };
}

/** Application beans, their wiring and their routes, from the two Actuator responses. */
export function applicationStructure(beansBody, mappingsBody) {
  const beans = new Map(Object.values(beansBody.contexts || {})
    .flatMap((context) => Object.entries(context.beans || {}))
    .filter(([, bean]) => isApplication(bean.type)));
  const handlers = Object.values(mappingsBody?.contexts || {})
    .flatMap((context) => Object.values(context.mappings?.dispatcherServlets || {}).flat())
    .map((mapping) => mapping.details?.handlerMethod?.className)
    .filter(isApplication);
  const simple = (type) => type.split('.').pop();
  const isRepository = (name) => /Repository$/.test(beans.get(name)?.type || '');
  const controllers = [...beans.values()]
    .filter((bean) => /Controller$/.test(bean.type))
    .map((bean) => ({
      name: simple(bean.type),
      repositories: bean.dependencies.filter(isRepository).map((name) => simple(beans.get(name).type)),
      routes: handlers.filter((className) => className === bean.type).length,
    }))
    .sort((a, b) => b.routes - a.routes || a.name.localeCompare(b.name));
  return { controllers, routes: handlers.length, cycles: findCycles(beans) };
}

/** Dependency cycles met by a depth-first search, each as a path that ends where it starts. */
function findCycles(beans) {
  const state = new Map();
  const cycles = [];
  const visit = (name, path) => {
    if (state.get(name) === 'done') {
      return;
    }
    if (state.get(name) === 'open') {
      cycles.push([...path.slice(path.indexOf(name)), name]);
      return;
    }
    state.set(name, 'open');
    beans.get(name).dependencies.filter((dependency) => beans.has(dependency)).forEach((dependency) => visit(dependency, [...path, name]));
    state.set(name, 'done');
  };
  beans.forEach((_, name) => visit(name, []));
  return cycles;
}
