/**
 * An error in what the caller asked for, such as an unknown pass or a road number
 * that can't be read. The caller can fix it, so monitoring doesn't report it as a
 * server fault and the error doesn't point agents at report_problem.
 */
export class InputError extends Error {
  override name = "InputError";
}
