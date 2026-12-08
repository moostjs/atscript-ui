import {
  $,
  ann,
  bool,
  date,
  email,
  labelled,
  literals,
  num,
  text,
  timestamp,
  type Handle,
} from "./annotated";

/**
 * The form scenario's model: about 40 fields of mixed kinds — text, textarea,
 * number, boolean, date, datetime, select (literal union and
 * `@ui.form.options`), radio, a nested object and an array of objects.
 */

const required = (h: Handle, message: string) => ann(h, "expect.minLength", { length: 1, message });
const int = (label: string) =>
  ann(labelled($().designType("number").tags("int", "number"), label), "expect.int", {});

function options(label: string, values: readonly string[]): Handle {
  let h = ann(text(label), "ui.form.type", "select");
  for (const v of values) h = ann(h, "ui.form.options", { label: v, value: v }, true);
  return h;
}

const opt = (h: Handle) => h.optional().$type;

const address = $("object")
  .prop("street", required(text("Street", "1 Main St"), "Street is required").$type)
  .prop("city", text("City").$type)
  .prop("zip", text("Zip").$type)
  .prop("region", opt(text("Region")))
  .prop("country", options("Country", ["NL", "DE", "FR", "PT", "NO"]).$type);
labelled(address, "Address");

const project = $("object")
  .prop("name", required(text("Project", "Apollo"), "Project is required").$type)
  .prop("role", literals("Role", ["owner", "contributor", "reviewer"]).$type)
  .prop("hours", num("Hours").$type)
  .prop("billable", bool("Billable").$type);

const projects = labelled($("array").of(project.$type), "Projects");
ann(projects, "ui.form.label.singular", "project");

export const BenchForm = labelled(
  $("object")
    // ── Identity ──
    .prop("firstName", required(text("First name", "Jane"), "First name is required").$type)
    .prop("lastName", required(text("Last name", "Doe"), "Last name is required").$type)
    .prop("nickname", opt(text("Nickname")))
    .prop("email", email("Email").$type)
    .prop("phone", text("Phone", "+31 20 000 0000").$type)
    .prop("website", opt(text("Website")))
    .prop("employeeId", text("Employee ID").$type)
    .prop("pronouns", opt(text("Pronouns")))
    // ── Work ──
    .prop("company", text("Company").$type)
    .prop("jobTitle", text("Job title").$type)
    .prop("manager", text("Manager").$type)
    .prop("costCenter", text("Cost center").$type)
    .prop(
      "department",
      literals("Department", ["engineering", "sales", "support", "finance"]).$type,
    )
    .prop("seniority", literals("Seniority", ["junior", "mid", "senior", "lead"]).$type)
    .prop(
      "contactMethod",
      ann(literals("Contact method", ["email", "phone", "chat"]), "ui.form.type", "radio").$type,
    )
    .prop("timezone", options("Time zone", ["UTC", "CET", "EET", "WET"]).$type)
    .prop("bio", ann(text("Bio"), "ui.form.type", "textarea").$type)
    // ── Numbers ──
    .prop("age", int("Age").$type)
    .prop("salary", num("Salary").$type)
    .prop("rating", num("Rating").$type)
    .prop("hoursPerWeek", opt(int("Hours per week")))
    .prop("officeFloor", int("Office floor").$type)
    // ── Flags ──
    .prop("active", bool("Active").$type)
    .prop("newsletter", bool("Newsletter").$type)
    .prop("remote", bool("Remote").$type)
    .prop("parking", bool("Parking").$type)
    // ── Dates ──
    .prop("birthDate", date("Birth date").$type)
    .prop("startDate", date("Start date").$type)
    .prop("lastLogin", timestamp("Last login").$type)
    // ── Structure ──
    .prop("address", address.$type)
    .prop("projects", projects.$type),
  "Employee",
).$type;

/** The three array items the scenario seeds before mounting. */
export const SEED_PROJECTS = [
  { name: "Apollo", role: "owner", hours: 120, billable: true },
  { name: "Gemini", role: "contributor", hours: 40, billable: false },
  { name: "Mercury", role: "reviewer", hours: 12, billable: true },
];
