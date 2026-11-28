export const PLANS_TYPES = {
  PlansClient: Symbol.for('PlansClient'), // browser: the HTTP client of /api/db/dashboards, /api/db/settings and the piece resources
  PlanSync: Symbol.for('PlanSync'), // browser: the sync engine behind dbStorage and the plan switching
  DashboardsRepository: Symbol.for('PlansDashboardsRepository'), // server
  PlansRepository: Symbol.for('PlansPlansRepository'), // server: the working plan and its versions
  PlansUseCase: Symbol.for('PlansUseCase'), // server: what the plan routes do
};
