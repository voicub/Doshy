/** How other features open the mobile dashboards configurator (they never touch its store). */
export interface IMobileConfigurator {
  /** Shows the list of mobile dashboards. A guest link never opens it: it is an editor of the owner's data. */
  open(): void;
}
