import type { ComponentProps, ReactElement, ReactNode } from "react";
import { isValidElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CourtEditorDialog from "../app/components/court-editor-dialog";
import CourtEditorForm from "../app/components/court-editor-form";
import type { Court } from "../app/types/court";

type HookHarness = {
  cursor: number;
  slots: unknown[];
};

type ElementProps = {
  children?: ReactNode;
  [key: string]: unknown;
};

type FormProps = ComponentProps<typeof CourtEditorForm>;

const harness = vi.hoisted(() => ({
  activeHooks: null as HookHarness | null,
  useState: vi.fn(),
  useRef: vi.fn(),
  useEffect: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (...args: unknown[]) => harness.useState(...args),
    useRef: (...args: unknown[]) => harness.useRef(...args),
    useEffect: (...args: unknown[]) => harness.useEffect(...args),
  };
});

const editingCourt: Court = {
  id: "court-17",
  name: "Riverside Indoor Court",
  description: "Indoor courts near the river.",
  category: "Indoor",
  pricePerHour: 350.5,
  location: "Cebu City",
  amenities: ["Parking", "Lighting"],
  operatingHours: "Monday, 8:00 AM - 10:00 PM",
  openingTime: "08:00",
  closingTime: "22:00",
  operatingDays: [1],
  artwork: "indoor",
  image: "/img/riverside.png",
  available: true,
};

const validSubmittedValues: Omit<Court, "id"> = {
  name: "New Harbor Court",
  description: "An outdoor court beside the harbor.",
  category: "Outdoor",
  pricePerHour: 325,
  location: "Cebu Harbor",
  amenities: ["Parking"],
  operatingHours: "Monday · 7:30 AM - 9:00 PM",
  openingTime: "07:30",
  closingTime: "21:00",
  operatingDays: [1],
  artwork: "outdoor",
  image: undefined,
  available: false,
};

function createHookHarness(): HookHarness {
  return { cursor: 0, slots: [] };
}

function renderForm(hooks: HookHarness, props: FormProps) {
  harness.activeHooks = hooks;
  hooks.cursor = 0;
  return CourtEditorForm(props);
}

function renderDialog(hooks: HookHarness, props: ComponentProps<typeof CourtEditorDialog>) {
  harness.activeHooks = hooks;
  hooks.cursor = 0;
  return CourtEditorDialog(props);
}

function allElements(node: ReactNode): ReactElement<ElementProps>[] {
  if (Array.isArray(node)) return node.flatMap((child) => allElements(child));
  if (!isValidElement(node)) return [];

  const element = node as ReactElement<ElementProps>;
  return [element, ...allElements(element.props.children)];
}

function textContent(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (isValidElement(node)) return textContent((node.props as ElementProps).children);
  return "";
}

function propsOf(element: ReactElement<ElementProps>) {
  return element.props;
}

function findElement(
  tree: ReactNode,
  predicate: (element: ReactElement<ElementProps>) => boolean,
) {
  return allElements(tree).find(predicate);
}

function findField(tree: ReactNode, id: string) {
  const field = findElement(tree, (element) => propsOf(element).id === id);
  if (!field) throw new Error(`Expected form field ${id}.`);
  return field;
}

function findForm(tree: ReactNode) {
  const form = findElement(tree, (element) => element.type === "form");
  if (!form) throw new Error("Expected the court editor form element.");
  return form;
}

function submit(tree: ReactNode) {
  const onSubmit = propsOf(findForm(tree)).onSubmit;
  if (typeof onSubmit !== "function") throw new Error("Expected the form submit handler.");
  return (onSubmit as (event: { preventDefault: () => void }) => Promise<void>)( {
    preventDefault: vi.fn(),
  });
}

function changeField(
  hooks: HookHarness,
  props: FormProps,
  id: string,
  value: string,
) {
  const tree = renderForm(hooks, props);
  const onChange = propsOf(findField(tree, id)).onChange;
  if (typeof onChange !== "function") throw new Error(`Expected ${id} to have onChange.`);
  (onChange as (event: { target: { value: string } }) => void)({ target: { value } });
  return renderForm(hooks, props);
}

function toggleCheckboxByLabel(hooks: HookHarness, props: FormProps, labelText: string) {
  const tree = renderForm(hooks, props);
  const label = findElement(
    tree,
    (element) => element.type === "label" && textContent(element).trim() === labelText,
  );
  if (!label) throw new Error(`Expected checkbox label ${labelText}.`);
  const checkbox = findElement(
    label,
    (element) => element.type === "input" && propsOf(element).type === "checkbox",
  );
  if (!checkbox) throw new Error(`Expected checkbox for ${labelText}.`);
  const onChange = propsOf(checkbox).onChange;
  if (typeof onChange !== "function") throw new Error(`Expected ${labelText} change handler.`);
  (onChange as () => void)();
  return renderForm(hooks, props);
}

function fillValidForm(hooks: HookHarness, props: FormProps) {
  changeField(hooks, props, "court-name", "  New Harbor Court  ");
  changeField(hooks, props, "court-location", "  Cebu Harbor  ");
  changeField(hooks, props, "court-description", "  An outdoor court beside the harbor.  ");
  changeField(hooks, props, "court-type", "Outdoor");
  changeField(hooks, props, "court-rate", "325");
  changeField(hooks, props, "court-opening-time", "07:30");
  changeField(hooks, props, "court-closing-time", "21:00");

  let tree = renderForm(hooks, props);
  const amenity = allElements(tree).find((element) => propsOf(element).type === "checkbox");
  if (!amenity) throw new Error("Expected an amenity checkbox.");
  const toggleAmenity = propsOf(amenity).onChange;
  if (typeof toggleAmenity !== "function") throw new Error("Expected the amenity change handler.");
  (toggleAmenity as () => void)();
  tree = renderForm(hooks, props);

  const mondayLabel = findElement(
    tree,
    (element) =>
      element.type === "label" &&
      textContent(element).trim() === "Monday",
  );
  if (!mondayLabel) throw new Error("Expected the Monday label.");

  const mondayCheckbox = findElement(
    mondayLabel,
    (element) =>
      element.type === "input" &&
      propsOf(element).type === "checkbox",
  );
  if (!mondayCheckbox) throw new Error("Expected the Monday checkbox.");

  if (propsOf(mondayCheckbox).checked !== true) {
    const selectMonday = propsOf(mondayCheckbox).onChange;
    if (typeof selectMonday !== "function") {
      throw new Error("Expected the Monday checkbox handler.");
    }

    (selectMonday as () => void)();
    tree = renderForm(hooks, props);
  }

  const statusChange = propsOf(findField(tree, "court-status")).onChange;
  if (typeof statusChange !== "function") throw new Error("Expected the availability change handler.");
  (statusChange as (event: { target: { value: string } }) => void)({
    target: { value: "false" },
  });
  return renderForm(hooks, props);
}

function makeProps(overrides: Partial<FormProps> = {}): FormProps {
  return {
    initialCourt: null,
    onSave: vi.fn(),
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe("CourtEditorForm", () => {
  let hooks: HookHarness;

  beforeEach(() => {
    vi.clearAllMocks();
    hooks = createHookHarness();
    harness.activeHooks = null;

    harness.useState.mockImplementation((initial: unknown) => {
      const activeHooks = harness.activeHooks;
      if (!activeHooks) throw new Error("useState called without an active hook harness.");
      const index = activeHooks.cursor++;
      if (!(index in activeHooks.slots)) {
        activeHooks.slots[index] = typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      }
      const setState = (next: unknown) => {
        const current = activeHooks.slots[index];
        activeHooks.slots[index] = typeof next === "function"
          ? (next as (value: unknown) => unknown)(current)
          : next;
      };
      return [activeHooks.slots[index], setState];
    });
    harness.useRef.mockImplementation((initial: unknown) => {
      const activeHooks = harness.activeHooks;
      if (!activeHooks) throw new Error("useRef called without an active hook harness.");
      const index = activeHooks.cursor++;
      if (!(index in activeHooks.slots)) activeHooks.slots[index] = { current: initial };
      return activeHooks.slots[index];
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("initializes create mode with blank values", () => {
    const tree = renderForm(hooks, makeProps());

    expect(propsOf(findField(tree, "court-name")).value).toBe("");
    expect(propsOf(findField(tree, "court-description")).value).toBe("");
    expect(propsOf(findField(tree, "court-type")).value).toBe("");
    expect(propsOf(findField(tree, "court-location")).value).toBe("");
    expect(propsOf(findField(tree, "court-rate")).value).toBe("");
    expect(propsOf(findField(tree, "court-opening-time")).value).toBe("");
    expect(propsOf(findField(tree, "court-closing-time")).value).toBe("");
    expect(propsOf(findField(tree, "court-status")).value).toBe("");
    expect(allElements(tree).filter((element) => propsOf(element).type === "checkbox")
      .every((element) => propsOf(element).checked === false)).toBe(true);
  });

  it("populates edit mode values", () => {
    const tree = renderForm(hooks, makeProps({ initialCourt: editingCourt }));

    expect(propsOf(findField(tree, "court-name")).value).toBe(editingCourt.name);
    expect(propsOf(findField(tree, "court-description")).value).toBe(editingCourt.description);
    expect(propsOf(findField(tree, "court-type")).value).toBe("Indoor");
    expect(propsOf(findField(tree, "court-location")).value).toBe("Cebu City");
    expect(propsOf(findField(tree, "court-rate")).value).toBe("350.5");
    expect(propsOf(findField(tree, "court-opening-time")).value).toBe("08:00");
    expect(propsOf(findField(tree, "court-closing-time")).value).toBe("22:00");
    expect(propsOf(findField(tree, "court-status")).value).toBe("true");
    const amenitiesFieldset = findElement(
      tree,
      (element) =>
        element.type === "fieldset" &&
        allElements(element.props.children).some(
          (child) => child.type === "legend" && textContent(child).trim() === "Amenities",
        ),
    );
    if (!amenitiesFieldset) throw new Error("Expected the Amenities fieldset.");
    const checkboxes = allElements(amenitiesFieldset).filter(
      (element) => propsOf(element).type === "checkbox",
    );
    expect(checkboxes.filter((element) => propsOf(element).checked === true)).toHaveLength(2);
  });

  it("shows all missing-field validation errors and does not save", async () => {
    const props = makeProps();
    await submit(renderForm(hooks, props));
    const tree = renderForm(hooks, props);

    for (const message of [
      "Court name is required.",
      "Description is required.",
      "Select a court type.",
      "Location is required.",
      "Enter an hourly rate greater than zero.",
      "Opening time is required.",
      "Closing time is required.",
      "Select at least one amenity.",
      "Select an availability status.",
    ]) {
      expect(textContent(tree)).toContain(message);
    }
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it("rejects whitespace text, non-positive rates, and closing times before opening", async () => {
    const props = makeProps();
    fillValidForm(hooks, props);
    changeField(hooks, props, "court-name", "   ");
    changeField(hooks, props, "court-location", "   ");
    changeField(hooks, props, "court-description", "   ");
    changeField(hooks, props, "court-rate", "0");
    changeField(hooks, props, "court-closing-time", "07:29");

    await submit(renderForm(hooks, props));
    let tree = renderForm(hooks, props);

    expect(textContent(tree)).toContain("Court name is required.");
    expect(textContent(tree)).toContain("Description is required.");
    expect(textContent(tree)).toContain("Location is required.");
    expect(textContent(tree)).toContain("Enter an hourly rate greater than zero.");
    expect(textContent(tree)).toContain("Closing time must be later than opening time.");
    expect(props.onSave).not.toHaveBeenCalled();

    changeField(hooks, props, "court-rate", "not-a-number");
    await submit(renderForm(hooks, props));
    tree = renderForm(hooks, props);
    expect(textContent(tree)).toContain("Enter an hourly rate greater than zero.");
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it("submits trimmed editor values without making an API request", async () => {
    const onSave = vi.fn<(changes: Omit<Court, "id">) => void | Promise<void>>();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const props = makeProps({ onSave });
    const tree = fillValidForm(hooks, props);

    await submit(tree);

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(validSubmittedValues);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("awaits onSave and reflects the parent-provided asynchronous pending state", async () => {
    const request = deferred<void>();
    const onSave = vi.fn(() => request.promise);
    const props = makeProps({ onSave });
    const validTree = fillValidForm(hooks, props);
    let submissionFinished = false;
    const submission = submit(validTree).then(() => { submissionFinished = true; });

    expect(submissionFinished).toBe(false);
    expect(onSave).toHaveBeenCalledTimes(1);
    const pendingTree = renderForm(hooks, { ...props, isSubmitting: true });
    expect(propsOf(findForm(pendingTree))["aria-busy"]).toBe(true);
    await submit(pendingTree);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(findElement(pendingTree, (element) => propsOf(element).role === "status")).toBeUndefined();

    request.resolve();
    await submission;
    expect(submissionFinished).toBe(true);
    const settledTree = renderForm(hooks, props);
    expect(propsOf(findForm(settledTree))["aria-busy"]).toBeUndefined();
  });

  it("blocks a second submit while the first onSave promise is pending", async () => {
    const request = deferred<void>();
    const onSave = vi.fn(() => request.promise);
    const props = makeProps({ onSave });
    const validTree = fillValidForm(hooks, props);
    const firstSubmission = submit(validTree);
    await submit(validTree);

    expect(onSave).toHaveBeenCalledTimes(1);
    request.resolve();
    await firstSubmission;
  });

  it("retains values after onSave rejects and allows a corrected resubmission", async () => {
    const saveFailure = new Error("Unable to save court.");
    const onSave = vi.fn()
      .mockRejectedValueOnce(saveFailure)
      .mockResolvedValueOnce(undefined);
    const props = makeProps({ onSave });
    fillValidForm(hooks, props);

    await expect(submit(renderForm(hooks, props))).rejects.toBe(saveFailure);
    let tree = renderForm(hooks, { ...props, submissionError: saveFailure.message });
    expect(propsOf(findField(tree, "court-name")).value).toBe("  New Harbor Court  ");
    expect(textContent(tree)).toContain("Unable to save court.");

    changeField(hooks, props, "court-name", "Corrected Harbor Court");
    tree = renderForm(hooks, props);
    await submit(tree);
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenLastCalledWith(expect.objectContaining({
      name: "Corrected Harbor Court",
    }));
  });

  it("shows server field errors separately and clears a field error when corrected", async () => {
    const onSave = vi.fn();
    const props = makeProps({
      onSave,
      submissionError: "The hourly rate must be at least 0.",
      serverFieldErrors: { pricePerHour: "The hourly rate must be at least 0." },
    });
    let tree = renderForm(hooks, props);

    expect(propsOf(findField(tree, "court-rate"))["aria-invalid"]).toBe(true);
    expect(textContent(tree)).toContain("The hourly rate must be at least 0.");
    expect(allElements(tree).filter((element) => propsOf(element).role === "alert")).toHaveLength(2);
    expect(findElement(
      tree,
      (element) => propsOf(element).id === "court-pricePerHour-error",
    )).toBeDefined();

    tree = fillValidForm(hooks, props);
    expect(propsOf(findField(tree, "court-rate"))["aria-invalid"]).toBe(false);
    await submit(tree);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("prevents submission while externally pending or locked", async () => {
    const onSave = vi.fn();
    const pendingProps = makeProps({
      onSave,
      isSubmitting: true,
    });
    let tree = renderForm(hooks, pendingProps);
    await submit(tree);
    expect(onSave).not.toHaveBeenCalled();

    const lockedProps = makeProps({
      onSave,
      isSubmitLocked: true,
    });
    tree = renderForm(hooks, lockedProps);
    await submit(tree);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("renders mode-specific dialog headings and persistent external form actions", () => {
    const tree = renderDialog(hooks, {
      open: true,
      dismissalLocked: false,
      dirty: true,
      title: "Add New Court",
      description: "New courts are saved to the shared court listings.",
      isSubmitting: false,
      isSubmitLocked: false,
      submitLabel: "Create Court",
      submitPendingLabel: "Saving court...",
      submitLockedLabel: "Refresh before retrying",
      onRequestClose: vi.fn(),
      children: <form id="court-editor-form" />,
    });

    const dialog = findElement(tree, (element) => element.type === "dialog");
    expect(dialog).toBeDefined();
    expect(propsOf(dialog as ReactElement<ElementProps>)["aria-labelledby"]).toBe("court-editor-title");
    expect(propsOf(dialog as ReactElement<ElementProps>)["data-dirty"]).toBe(true);
    expect(textContent(tree)).toContain("Add New Court");
    expect(propsOf(findElement(tree, (element) => propsOf(element).id === "court-editor-description") as ReactElement<ElementProps>).id).toBe("court-editor-description");
    const submitButton = findElement(tree, (element) => propsOf(element).type === "submit");
    expect(propsOf(submitButton as ReactElement<ElementProps>).form).toBe("court-editor-form");
    expect(textContent(submitButton as ReactElement<ElementProps>)).toContain("Create Court");
    expect(textContent(tree)).toContain("Cancel");
  });

  it("tracks every scalar field against the opening baseline and resets dirty state when reverted", () => {
    const onDirtyChange = vi.fn();
    const props = makeProps({
      initialCourt: { ...editingCourt, operatingDays: [1, 2] },
      onDirtyChange,
    });
    const fieldCases = [
      ["court-name", "Changed court", editingCourt.name],
      ["court-description", "Changed description", editingCourt.description],
      ["court-type", "Outdoor", "Indoor"],
      ["court-location", "Mandaue City", editingCourt.location],
      ["court-rate", "400", "350.5"],
      ["court-opening-time", "09:00", "08:00"],
      ["court-closing-time", "23:00", "22:00"],
      ["court-status", "false", "true"],
    ];

    for (const [fieldId, changedValue, originalValue] of fieldCases) {
      changeField(hooks, props, fieldId, changedValue);
      expect(onDirtyChange).toHaveBeenLastCalledWith(true);
      changeField(hooks, props, fieldId, originalValue);
      expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    }
  });

  it("keeps dirty state after client validation errors without saving", async () => {
    const onDirtyChange = vi.fn();
    const onSave = vi.fn();
    const props = makeProps({ onDirtyChange, onSave });
    changeField(hooks, props, "court-name", "Incomplete court");

    await submit(renderForm(hooks, props));

    expect(onSave).not.toHaveBeenCalled();
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    expect(textContent(renderForm(hooks, props))).toContain("Description is required.");
  });

  it("compares amenities and operating days as sets and preserves dirty state after submission errors", async () => {
    const onDirtyChange = vi.fn();
    const onSave = vi.fn().mockRejectedValue(new Error("Save failed"));
    const props = makeProps({
      initialCourt: { ...editingCourt, operatingDays: [1, 2] },
      onDirtyChange,
      onSave,
    });

    toggleCheckboxByLabel(hooks, props, "Parking");
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    toggleCheckboxByLabel(hooks, props, "Parking");
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    toggleCheckboxByLabel(hooks, props, "Monday");
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    toggleCheckboxByLabel(hooks, props, "Monday");
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);

    fillValidForm(hooks, props);
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    await expect(submit(renderForm(hooks, props))).rejects.toThrow("Save failed");
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });
});
