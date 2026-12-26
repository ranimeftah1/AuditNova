/**
 * Students use the tax tools on an invented company. The dashboard sets this once
 * it knows the account, and the printed declarations then carry a clear mark.
 */
let training = false;

export const setTrainingMode = (on: boolean) => {
  training = on;
};
export const isTrainingMode = () => training;

/** The pages that hold the records of the training company. */
export const TRAINING_PAGES = [
  "/dashboard/invoices",
  "/dashboard/payroll",
  "/dashboard/g50",
  "/dashboard/scf",
  "/dashboard/annual-tax",
];
