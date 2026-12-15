import type { ComponentProps, ReactElement, ReactNode } from "react";
import { isValidElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminCourtManagement from "../app/components/admin-court-management";
import Button from "../app/components/button";
import CourtEditorForm from "../app/components/court-editor-form";
import CourtEditorDialog from "../app/components/court-editor-dialog";
import type { Court } from "../app/types/court";
import { AdminCourtsApiError } from "../app/lib/admin-courts-api";
import type {
  ApiCourt,
  CreateAdminCourtPayload,
  UpdateAdminCourtPayload,
  UpdateAdminCourtResponse,
} from "../app/types/court";

type HookHarness = {
  cursor: number;
  slots: unknown[];
  effects: Array<() => void | (() => void)>;
};

type ElementProps = {
  children?: ReactNode;
  [key: string]: unknown;
};

const harness = vi.hoisted(() => ({
  activeHooks: null as HookHarness | null,
  useState: vi.fn(),
  useEffect: vi.fn(),
  useMemo: vi.fn(),
  useRef: vi.fn(),
  getAdminCourts: vi.fn(),
  createAdminCourt: vi.fn(),
  updateAdminCourt: vi.fn(),
  refreshUser: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (...args: unknown[]) => harness.useState(...args),
    useEffect: (...args: unknown[]) => harness.useEffect(...args),
    useMemo: (...args: unknown[]) => harness.useMemo(...args),
    useRef: (...args: unknown[]) => harness.useRef(...args),
  };
});

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({ refreshUser: harness.refreshUser }),
}));

vi.mock("../app/lib/admin-courts-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../app/lib/admin-courts-api")>();
  return {
    ...actual,
    getAdminCourts: (...args: unknown[]) => {
      const result = harness.getAdminCourts(...args);
      if (args.length === 0) return result;
      return Promise.resolve(result).then((value: unknown) => {
        if (!Array.isArray(value)) return value;
        return {
          courts: value,
          currentPage: 1,
          perPage: 15,
          total: value.length,
          lastPage: 1,
          from: value.length ? 1 : null,
          to: value.length || null,
        };
      });
    },
    createAdminCourt: (...args: unknown[]) => harness.createAdminCourt(...args),
    updateAdminCourt: (...args: unknown[]) => harness.updateAdminCourt(...args),
  };
});

const initialApiCourt: ApiCourt = {
  id: 17,
  name: "Riverside Indoor Court",
  type: "Indoor",
  description: "Indoor courts near the river.",
  hourly_rate: "350.50",
  status: "available",
  location: "Cebu City",
  amenities: ["Parking", "Lighting"],
  opening_time: "08:00:00",
  closing_time: "22:00:00",
  operating_days: ["Monday", "Tuesday"],
  image: null,
  created_at: null,
  updated_at: null,
};

const createdApiCourt: ApiCourt = {
  ...initialApiCourt,
  id: 42,
  name: "New Harbor Court",
  type: "Outdoor",
  hourly_rate: 325,
  status: "unavailable",
  location: "Cebu Harbor",
  opening_time: "07:30:00",
  closing_time: "21:00:00",
  operating_days: ["Monday"],
};

const updatedApiCourt: ApiCourt = {
  ...initialApiCourt,
  name: "Riverside Updated Court",
  description: "Renovated indoor courts near the river.",
  hourly_rate: "425.00",
  status: "unavailable",
  location: "Mandaue City",
  amenities: ["Restrooms", "Seating"],
  opening_time: "09:00:00",
  closing_time: "23:00:00",
};

const validChanges: Omit<Court, "id"> = {
  name: "New Harbor Court",
  description: "An outdoor court beside the harbor.",
  category: "Outdoor",
  pricePerHour: 325,
  location: "Cebu Harbor",
  amenities: ["Parking", "Lighting"],
  operatingHours: "Monday · 7:30 AM - 9:00 PM",
  openingTime: "07:30",
  closingTime: "21:00",
  operatingDays: [1],
  artwork: "outdoor",
  image: undefined,
  available: false,
};

function createHookHarness(): HookHarness {
  return { cursor: 0, slots: [], effects: [] };
}

function renderWith<T>(hooks: HookHarness, render: () => T): T {
  harness.activeHooks = hooks;
  hooks.cursor = 0;
  hooks.effects = [];
  return render();
}

function allElements(node: ReactNode): ReactElement<ElementProps>[] {
  if (Array.isArray(node)) {
    return node.flatMap((child) => allElements(child));
  }

  if (!isValidElement(node)) {
    return [];
  }

  const element = node as ReactElement<ElementProps>;
  return [element, ...allElements(element.props.children)];
}

function textContent(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }

  if (Array.isArray(node)) {
    return node.map(textContent).join("");
  }

  if (isValidElement(node)) {
    return textContent((node.props as ElementProps).children);
  }

  return "";
}

function propsOf(element: ReactElement<ElementProps>): ElementProps {
  return element.props;
}

function findElement(
  node: ReactNode,
  predicate: (element: ReactElement<ElementProps>) => boolean,
): ReactElement<ElementProps> | undefined {
  return allElements(node).find(predicate);
}

function findButton(node: ReactNode, label: string) {
  return findElement(
    node,
    (element) => element.type === Button && textContent(element.props.children).trim() === label,
  );
}

function findNativeButton(node: ReactNode, label: string) {
  return findElement(
    node,
    (element) => element.type === "button" && textContent(element.props.children).trim() === label,
  );
}

function createButtonClick(element: ReactElement<ElementProps> | undefined) {
  const onClick = propsOf(element as ReactElement<ElementProps>).onClick;
  if (typeof onClick !== "function") {
    throw new Error("Expected the button to have an onClick handler.");
  }
  return onClick as (...args: unknown[]) => void;
}

function renderManagement(hooks: HookHarness) {
  return renderWith(hooks, () => AdminCourtManagement());
}

function renderEditor(
  hooks: HookHarness,
  props: ElementProps,
) {
  return renderWith(hooks, () => CourtEditorForm(props as never));
}

function renderDialog(hooks: HookHarness, props: ComponentProps<typeof CourtEditorDialog>) {
  return renderWith(hooks, () => CourtEditorDialog(props));
}

async function loadCourts(hooks: HookHarness) {
  const tree = renderManagement(hooks);
  const effect = hooks.effects[0];
  if (!effect) throw new Error("Expected the court loading effect.");
  effect();
  await flushPromises();
  return tree;
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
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

async function openCreationEditor(hooks: HookHarness) {
  const tree = renderManagement(hooks);
  const trigger = { focus: vi.fn() } as unknown as HTMLButtonElement;
  createButtonClick(findButton(tree, "Add Court"))({ currentTarget: trigger });
  const openedTree = renderManagement(hooks);
  const dialog = findElement(openedTree, (element) => element.type === CourtEditorDialog);
  expect(dialog).toBeDefined();
  expect(propsOf(dialog as ReactElement<ElementProps>).open).toBe(true);
  expect(propsOf(dialog as ReactElement<ElementProps>).title).toBe("Add New Court");
  expect(propsOf(dialog as ReactElement<ElementProps>).submitLabel).toBe("Create Court");
  expect((propsOf(dialog as ReactElement<ElementProps>).returnFocusRef as { current: HTMLElement | null }).current).toBe(trigger);
  const editor = findElement(openedTree, (element) => element.type === CourtEditorForm);
  if (!editor) throw new Error("Expected the court editor to open.");
  return { tree: openedTree, editor, props: propsOf(editor), trigger };
}

async function openEditEditor(hooks: HookHarness) {
  await loadCourts(hooks);
  await flushPromises();
  const tree = renderManagement(hooks);
  const editButton = findNativeButton(tree, "Edit");
  if (!editButton) throw new Error("Expected the court Edit button.");
  const onClick = propsOf(editButton).onClick;
  if (typeof onClick !== "function") throw new Error("Expected Edit to have an onClick handler.");
  const trigger = { focus: vi.fn() } as unknown as HTMLButtonElement;
  (onClick as (event: { currentTarget: HTMLButtonElement }) => void)({ currentTarget: trigger });

  const openTree = renderManagement(hooks);
  const dialog = findElement(openTree, (element) => element.type === CourtEditorDialog);
  expect(dialog).toBeDefined();
  expect(propsOf(dialog as ReactElement<ElementProps>).open).toBe(true);
  expect(propsOf(dialog as ReactElement<ElementProps>).title).toBe("Edit Court");
  expect(propsOf(dialog as ReactElement<ElementProps>).submitLabel).toBe("Save Changes");
  expect((propsOf(dialog as ReactElement<ElementProps>).returnFocusRef as { current: HTMLElement | null }).current).toBe(trigger);
  const editor = findElement(openTree, (element) => element.type === CourtEditorForm);
  if (!editor) throw new Error("Expected the court editor to open for editing.");
  return { tree: openTree, editor, props: propsOf(editor), trigger };
}

function changeEditorValue(
  hooks: HookHarness,
  props: ElementProps,
  id: string,
  value: string,
) {
  const tree = renderEditor(hooks, props);
  const input = findElement(tree, (element) => propsOf(element).id === id);
  if (!input) throw new Error(`Expected to find editor field ${id}.`);
  const onChange = propsOf(input).onChange;
  if (typeof onChange !== "function") throw new Error(`Expected ${id} to have onChange.`);
  (onChange as (event: { target: { value: string } }) => void)({ target: { value } });
  return renderEditor(hooks, props);
}

function toggleEditorWeekday(hooks: HookHarness, props: ElementProps, day: string) {
  const tree = renderEditor(hooks, props);
  const label = findElement(
    tree,
    (element) => element.type === "label" && textContent(element).trim() === day,
  );
  if (!label) throw new Error(`Expected the ${day} label.`);

  const checkbox = findElement(
    label,
    (element) => element.type === "input" && propsOf(element).type === "checkbox",
  );
  if (!checkbox) throw new Error(`Expected the ${day} checkbox.`);

  const onChange = propsOf(checkbox).onChange;
  if (typeof onChange !== "function") throw new Error(`Expected the ${day} checkbox handler.`);
  (onChange as () => void)();
  return renderEditor(hooks, props);
}

function fillEditor(hooks: HookHarness, props: ElementProps) {
  changeEditorValue(hooks, props, "court-name", "New Harbor Court");
  changeEditorValue(hooks, props, "court-location", "Cebu Harbor");
  changeEditorValue(hooks, props, "court-description", "An outdoor court beside the harbor.");
  changeEditorValue(hooks, props, "court-type", "Outdoor");
  changeEditorValue(hooks, props, "court-rate", "325");
  changeEditorValue(hooks, props, "court-opening-time", "07:30");
  changeEditorValue(hooks, props, "court-closing-time", "21:00");

  let tree = renderEditor(hooks, props);
  const amenity = findElement(
    tree,
    (element) => propsOf(element).type === "checkbox",
  );
  if (!amenity) throw new Error("Expected to find the amenity checkbox.");
  const onChange = propsOf(amenity).onChange;
  if (typeof onChange !== "function") throw new Error("Expected the amenity checkbox handler.");
  (onChange as () => void)();
  tree = renderEditor(hooks, props);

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
    tree = renderEditor(hooks, props);
  }

  const status = findElement(tree, (element) => propsOf(element).id === "court-status");
  if (!status) throw new Error("Expected to find the availability field.");
  const statusChange = propsOf(status).onChange;
  if (typeof statusChange !== "function") throw new Error("Expected the availability handler.");
  (statusChange as (event: { target: { value: string } }) => void)({
    target: { value: "false" },
  });
  return renderEditor(hooks, props);
}

function findForm(tree: ReactNode) {
  const form = findElement(tree, (element) => element.type === "form");
  if (!form) throw new Error("Expected the court editor form.");
  return form;
}

async function submitEditorForm(hooks: HookHarness, props: ElementProps) {
  const tree = renderEditor(hooks, props);
  const onSubmit = propsOf(findForm(tree)).onSubmit;
  if (typeof onSubmit !== "function") throw new Error("Expected the editor submit handler.");
  await (onSubmit as (event: { preventDefault: () => void }) => Promise<void>)({
    preventDefault: vi.fn(),
  });
}

describe("Admin Court Management creation workflow", () => {
  let managementHooks: HookHarness;
  let editorHooks: HookHarness;

  beforeEach(() => {
    vi.resetAllMocks();
    managementHooks = createHookHarness();
    editorHooks = createHookHarness();
    harness.activeHooks = null;

    harness.useState.mockImplementation((initial: unknown) => {
      const hooks = harness.activeHooks;
      if (!hooks) throw new Error("useState called without an active hook harness.");
      const index = hooks.cursor++;
      if (!(index in hooks.slots)) {
        hooks.slots[index] = typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      }
      const setState = (next: unknown) => {
        const current = hooks.slots[index];
        hooks.slots[index] = typeof next === "function"
          ? (next as (value: unknown) => unknown)(current)
          : next;
      };
      return [hooks.slots[index], setState];
    });
    harness.useEffect.mockImplementation((effect: () => void | (() => void)) => {
      const hooks = harness.activeHooks;
      if (!hooks) throw new Error("useEffect called without an active hook harness.");
      hooks.cursor += 1;
      hooks.effects.push(effect);
    });
    harness.useMemo.mockImplementation((factory: () => unknown) => {
      const hooks = harness.activeHooks;
      if (!hooks) throw new Error("useMemo called without an active hook harness.");
      hooks.cursor += 1;
      return factory();
    });
    harness.useRef.mockImplementation((initial: unknown) => {
      const hooks = harness.activeHooks;
      if (!hooks) throw new Error("useRef called without an active hook harness.");
      const index = hooks.cursor++;
      if (!(index in hooks.slots)) hooks.slots[index] = { current: initial };
      return hooks.slots[index];
    });

    harness.getAdminCourts.mockResolvedValue([initialApiCourt]);
    harness.createAdminCourt.mockResolvedValue({ status: 200, message: "Court created" });
    harness.updateAdminCourt.mockResolvedValue({
      status: 200,
      message: "Court updated",
      data: updatedApiCourt,
    } satisfies UpdateAdminCourtResponse);
    harness.refreshUser.mockResolvedValue(undefined);
  });

  it("shows loading during the initial GET and displays mapped court data", async () => {
    const request = deferred<ApiCourt[]>();
    harness.getAdminCourts.mockReturnValueOnce(request.promise);

    const initialTree = await loadCourts(managementHooks);
    expect(textContent(initialTree)).toContain("Loading courts...");
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(1);
    expect(harness.createAdminCourt).not.toHaveBeenCalled();

    request.resolve([initialApiCourt]);
    await flushPromises();
    const loadedTree = renderManagement(managementHooks);
    expect(textContent(loadedTree)).toContain("Riverside Indoor Court");
    expect(textContent(loadedTree)).toContain("Cebu City");
  });

  it("requests server-side pages and resets to page one when a filter changes", async () => {
    harness.getAdminCourts
      .mockResolvedValueOnce({
        courts: [initialApiCourt],
        currentPage: 1,
        perPage: 15,
        total: 21,
        lastPage: 2,
        from: 1,
        to: 15,
      })
      .mockResolvedValueOnce({
        courts: [createdApiCourt],
        currentPage: 2,
        perPage: 15,
        total: 21,
        lastPage: 2,
        from: 16,
        to: 21,
      })
      .mockResolvedValueOnce({
        courts: [createdApiCourt],
        currentPage: 1,
        perPage: 15,
        total: 1,
        lastPage: 1,
        from: 1,
        to: 1,
      });

    await loadCourts(managementHooks);
    let tree = renderManagement(managementHooks);
    expect(textContent(tree)).toContain("Showing 1–15 of 21 courts");

    const nextPage = findElement(
      tree,
      (element) => element.type === "button" && propsOf(element)["aria-label"] === "Next page",
    );
    createButtonClick(nextPage)();
    tree = renderManagement(managementHooks);
    const pageEffect = managementHooks.effects[0];
    if (!pageEffect) throw new Error("Expected the selected page request effect.");
    pageEffect();
    await flushPromises();
    tree = renderManagement(managementHooks);
    expect(textContent(tree)).toContain("New Harbor Court");
    expect(textContent(tree)).toContain("Showing 16–21 of 21 courts");
    expect(harness.getAdminCourts).toHaveBeenLastCalledWith({
      page: 2,
      perPage: 15,
      search: "",
      type: "All",
      availability: "All",
    });

    const typeFilter = findElement(
      tree,
      (element) => propsOf(element).id === "admin-court-type",
    );
    const onChange = propsOf(typeFilter as ReactElement<ElementProps>).onChange;
    if (typeof onChange !== "function") throw new Error("Expected the court type filter handler.");
    (onChange as (event: { target: { value: string } }) => void)({ target: { value: "Outdoor" } });
    renderManagement(managementHooks);
    const filterEffect = managementHooks.effects[0];
    if (!filterEffect) throw new Error("Expected the filtered court request effect.");
    filterEffect();
    await flushPromises();
    tree = renderManagement(managementHooks);
    expect(textContent(tree)).toContain("Showing 1–1 of 1 courts");
    expect(harness.getAdminCourts).toHaveBeenLastCalledWith({
      page: 1,
      perPage: 15,
      search: "",
      type: "Outdoor",
      availability: "All",
    });
  });

  it("shows an initial GET error and retries the list without creating a court", async () => {
    harness.getAdminCourts
      .mockRejectedValueOnce(new Error("Court service unavailable"));

    await loadCourts(managementHooks);
    await flushPromises();
    let tree = renderManagement(managementHooks);
    expect(textContent(tree)).toContain("Court service unavailable");

    const retry = findElement(
      tree,
      (element) => element.type === "button" && textContent(element.props.children).trim() === "Retry",
    );
    const onRetry = propsOf(retry as ReactElement<ElementProps>).onClick;
    if (typeof onRetry !== "function") throw new Error("Expected the Retry handler.");
    (onRetry as () => void)();

    const pendingRequest = deferred<ApiCourt[]>();
    harness.getAdminCourts.mockReturnValueOnce(pendingRequest.promise);
    tree = renderManagement(managementHooks);
    expect(textContent(tree)).toContain("Loading courts...");
    expect(textContent(tree)).not.toContain("Court service unavailable");
    const retryEffect = managementHooks.effects[0];
    if (!retryEffect) throw new Error("Expected the retry loading effect.");
    retryEffect();
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(2);

    pendingRequest.resolve([createdApiCourt]);
    await flushPromises();
    tree = renderManagement(managementHooks);
    expect(textContent(tree)).toContain("New Harbor Court");
    expect(harness.createAdminCourt).not.toHaveBeenCalled();
  });

  it("opens the create editor, preserves navigation and filters, enables Edit, and keeps Delete disabled", async () => {
    const tree = await loadCourts(managementHooks);
    const loadedTree = renderManagement(managementHooks);
    expect(textContent(tree)).toContain("Loading courts...");

    const addButton = findButton(loadedTree, "Add Court");
    expect(propsOf(addButton as ReactElement<ElementProps>).disabled).toBe(false);
    createButtonClick(addButton)();
    const openTree = renderManagement(managementHooks);
    const editor = findElement(openTree, (element) => element.type === CourtEditorForm);
    expect(editor).toBeDefined();
    expect(propsOf(editor as ReactElement<ElementProps>).initialCourt).toBeNull();
    expect(findElement(openTree, (element) => propsOf(element).id === "admin-court-search")).toBeDefined();
    expect(allElements(openTree).some((element) => propsOf(element).href === "/courts/17")).toBe(true);

    const loadedActionButtons = allElements(loadedTree).filter(
      (element) => element.type === "button" && ["Edit", "Delete"].includes(textContent(element.props.children).trim()),
    );
    expect(loadedActionButtons).toHaveLength(2);
    expect(propsOf(findNativeButton(loadedTree, "Edit") as ReactElement<ElementProps>).disabled).toBe(false);
    expect(propsOf(findNativeButton(loadedTree, "Delete") as ReactElement<ElementProps>).disabled).toBe(true);

    const openActionButtons = allElements(openTree).filter(
      (element) => element.type === "button" && ["Edit", "Delete"].includes(textContent(element.props.children).trim()),
    );
    expect(openActionButtons).toHaveLength(2);
    expect(openActionButtons.every((element) => propsOf(element).disabled === true)).toBe(true);
  });

  it("opens Edit with the selected court's persisted values prefilled", async () => {
    const { props } = await openEditEditor(managementHooks);

    expect(props.initialCourt).toMatchObject({
      id: "17",
      name: "Riverside Indoor Court",
      category: "Indoor",
      pricePerHour: 350.5,
      location: "Cebu City",
      available: true,
    });
    const form = renderEditor(editorHooks, props);
    expect(propsOf(findElement(form, (element) => propsOf(element).id === "court-name") as ReactElement<ElementProps>).value).toBe("Riverside Indoor Court");
    expect(propsOf(findElement(form, (element) => propsOf(element).id === "court-rate") as ReactElement<ElementProps>).value).toBe("350.5");
    expect(propsOf(findElement(form, (element) => propsOf(element).id === "court-status") as ReactElement<ElementProps>).value).toBe("true");
  });

  it("starts a fresh Add session after closing Edit instead of retaining edited values", async () => {
    const { tree: editTree, editor: editEditor } = await openEditEditor(managementHooks);
    const editKey = editEditor.key;
    changeEditorValue(editorHooks, propsOf(editEditor), "court-name", "Unsaved edit value");

    const editDialog = findElement(editTree, (element) => element.type === CourtEditorDialog);
    const requestClose = propsOf(editDialog as ReactElement<ElementProps>).onRequestClose;
    if (typeof requestClose !== "function") throw new Error("Expected the dialog close handler.");
    (requestClose as () => void)();

    let tree = renderManagement(managementHooks);
    createButtonClick(findButton(tree, "Add Court"))();
    tree = renderManagement(managementHooks);
    const addEditor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(addEditor).toBeDefined();
    expect(addEditor?.key).not.toBe(editKey);
    expect(propsOf(addEditor as ReactElement<ElementProps>).initialCourt).toBeNull();

    editorHooks.slots = [];
    editorHooks.cursor = 0;
    const addForm = renderEditor(editorHooks, propsOf(addEditor as ReactElement<ElementProps>));
    expect(propsOf(findElement(addForm, (element) => propsOf(element).id === "court-name") as ReactElement<ElementProps>).value).toBe("");
  });

  it("sends mapped values to updateAdminCourt and replaces the selected court with Laravel's saved response", async () => {
    harness.getAdminCourts.mockResolvedValueOnce([initialApiCourt, createdApiCourt]);
    const { props } = await openEditEditor(managementHooks);
    changeEditorValue(editorHooks, props, "court-name", "Riverside Renovated Court");
    changeEditorValue(editorHooks, props, "court-location", "Mandaue City");
    changeEditorValue(editorHooks, props, "court-description", "Renovated indoor courts near the river.");
    changeEditorValue(editorHooks, props, "court-type", "Indoor");
    changeEditorValue(editorHooks, props, "court-rate", "425");
    changeEditorValue(editorHooks, props, "court-opening-time", "09:00");
    changeEditorValue(editorHooks, props, "court-closing-time", "23:00");
    changeEditorValue(editorHooks, props, "court-status", "false");
    harness.getAdminCourts.mockResolvedValueOnce([updatedApiCourt, createdApiCourt]);

    await submitEditorForm(editorHooks, props);

    const expectedPayload: UpdateAdminCourtPayload = {
      name: "Riverside Renovated Court",
      type: "Indoor",
      hourly_rate: 425,
      status: "unavailable",
      description: "Renovated indoor courts near the river.",
      location: "Mandaue City",
      amenities: ["Parking", "Lighting"],
      opening_time: "09:00",
      closing_time: "23:00",
      operating_days: ["Monday", "Tuesday"],
    };
    expect(harness.updateAdminCourt).toHaveBeenCalledTimes(1);
    expect(harness.updateAdminCourt).toHaveBeenCalledWith("17", expectedPayload);

    renderManagement(managementHooks);
    const reloadEffect = managementHooks.effects[0];
    if (!reloadEffect) throw new Error("Expected the court refresh effect after update.");
    reloadEffect();
    await flushPromises();
    const tree = renderManagement(managementHooks);
    expect(findElement(tree, (element) => element.type === CourtEditorForm)).toBeUndefined();
    expect(textContent(tree)).toContain("Court updated successfully.");
    expect(textContent(tree)).toContain("Riverside Updated Court");
    expect(textContent(tree)).not.toContain("Riverside Indoor Court");
    expect(textContent(tree)).toContain("Mandaue City");
    expect(textContent(tree)).toContain("New Harbor Court");
    expect(textContent(tree)).toContain("2 courts");
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(2);
    expect(harness.createAdminCourt).not.toHaveBeenCalled();
  });

  it("sends PUT weekdays in Monday-to-Sunday order after unordered checkbox selections", async () => {
    const { props } = await openEditEditor(managementHooks);

    toggleEditorWeekday(editorHooks, props, "Monday");
    toggleEditorWeekday(editorHooks, props, "Tuesday");
    for (const day of ["Saturday", "Tuesday", "Sunday"]) {
      toggleEditorWeekday(editorHooks, props, day);
    }

    await submitEditorForm(editorHooks, props);

    expect(harness.updateAdminCourt).toHaveBeenCalledTimes(1);
    expect(harness.updateAdminCourt).toHaveBeenCalledWith(
      "17",
      expect.objectContaining({
        operating_days: ["Tuesday", "Saturday", "Sunday"],
      }),
    );
    expect(harness.createAdminCourt).not.toHaveBeenCalled();
  });

  it("shows the update pending state and prevents duplicate PUT submissions", async () => {
    const request = deferred<UpdateAdminCourtResponse>();
    harness.updateAdminCourt.mockReturnValueOnce(request.promise);
    const { props } = await openEditEditor(managementHooks);

    const firstSubmit = submitEditorForm(editorHooks, props);
    await flushPromises();
    const pendingTree = renderManagement(managementHooks);
    const pendingEditor = findElement(pendingTree, (element) => element.type === CourtEditorForm);
    expect(pendingEditor).toBeDefined();
    expect(propsOf(pendingEditor as ReactElement<ElementProps>).isSubmitting).toBe(true);
    const dialog = findElement(pendingTree, (element) => element.type === CourtEditorDialog);
    expect(propsOf(dialog as ReactElement<ElementProps>).submitPendingLabel).toBe("Saving court...");
    expect(propsOf(findNativeButton(pendingTree, "Edit") as ReactElement<ElementProps>).disabled).toBe(true);

    await (props.onSave as (changes: Omit<Court, "id">) => Promise<void>)(validChanges);
    expect(harness.updateAdminCourt).toHaveBeenCalledTimes(1);

    request.resolve({ status: 200, message: "Court updated", data: updatedApiCourt });
    await firstSubmit;
    expect(harness.updateAdminCourt).toHaveBeenCalledTimes(1);
  });

  it.each([
    [401, "Your authentication could not be verified. Checking authentication..."],
    [403, "You do not have permission to update courts."],
    [419, "Update denied"],
  ])("keeps the editor and entered values after update HTTP %i", async (status, expectedMessage) => {
    harness.updateAdminCourt.mockRejectedValueOnce(new AdminCourtsApiError("Update denied", status));
    const { props } = await openEditEditor(managementHooks);
    changeEditorValue(editorHooks, props, "court-name", "My corrected court name");
    await submitEditorForm(editorHooks, props);

    const tree = renderManagement(managementHooks);
    const editor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(editor).toBeDefined();
    expect(propsOf(editor as ReactElement<ElementProps>).submissionError).toBe(expectedMessage);
    const form = renderEditor(editorHooks, propsOf(editor as ReactElement<ElementProps>));
    expect(propsOf(findElement(form, (element) => propsOf(element).id === "court-name") as ReactElement<ElementProps>).value).toBe("My corrected court name");
    expect(textContent(tree)).not.toContain("Court updated successfully.");
    expect(harness.updateAdminCourt).toHaveBeenCalledTimes(1);
    expect(harness.createAdminCourt).not.toHaveBeenCalled();
    if (status === 401) expect(harness.refreshUser).toHaveBeenCalledTimes(1);
    else expect(harness.refreshUser).not.toHaveBeenCalled();
  });

  it("maps HTTP 422 update validation feedback to fields and retains edited values", async () => {
    harness.updateAdminCourt.mockRejectedValueOnce(
      new AdminCourtsApiError("The given data was invalid.", 422, {
        hourly_rate: ["The hourly rate is too high."],
        "amenities.0": ["The selected amenity is invalid."],
      }),
    );
    const { props } = await openEditEditor(managementHooks);
    changeEditorValue(editorHooks, props, "court-name", "Corrected Riverside Court");
    await submitEditorForm(editorHooks, props);

    const tree = renderManagement(managementHooks);
    const editor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(editor).toBeDefined();
    const editorProps = propsOf(editor as ReactElement<ElementProps>);
    expect(editorProps.serverFieldErrors).toMatchObject({
      pricePerHour: "The hourly rate is too high.",
      amenities: "The selected amenity is invalid.",
    });
    expect(editorProps.submissionError).toContain("hourly_rate: The hourly rate is too high.");
    const form = renderEditor(editorHooks, editorProps);
    expect(propsOf(findElement(form, (element) => propsOf(element).id === "court-name") as ReactElement<ElementProps>).value).toBe("Corrected Riverside Court");
    expect(textContent(form)).toContain("The hourly rate is too high.");
    expect(harness.updateAdminCourt).toHaveBeenCalledTimes(1);
  });

  it("keeps the editor after a network failure and does not retry the PUT", async () => {
    harness.updateAdminCourt.mockRejectedValueOnce(new TypeError("Network unavailable"));
    const { props } = await openEditEditor(managementHooks);
    changeEditorValue(editorHooks, props, "court-name", "Unsaved Riverside Changes");
    await submitEditorForm(editorHooks, props);

    const tree = renderManagement(managementHooks);
    const editor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(editor).toBeDefined();
    expect(propsOf(editor as ReactElement<ElementProps>).submissionError).toContain("Network unavailable");
    const form = renderEditor(editorHooks, propsOf(editor as ReactElement<ElementProps>));
    expect(propsOf(findElement(form, (element) => propsOf(element).id === "court-name") as ReactElement<ElementProps>).value).toBe("Unsaved Riverside Changes");
    expect(harness.updateAdminCourt).toHaveBeenCalledTimes(1);
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(1);
    expect(harness.createAdminCourt).not.toHaveBeenCalled();
  });

  it("maps editor values, waits for persisted refresh, then closes with success feedback", async () => {
    const refresh = deferred<ApiCourt[]>();
    harness.getAdminCourts
      .mockResolvedValueOnce([initialApiCourt])
      .mockReturnValueOnce(refresh.promise);
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);

    const onSave = props.onSave;
    if (typeof onSave !== "function") throw new Error("Expected the editor save callback.");
    const savePromise = (onSave as (changes: Omit<Court, "id">) => Promise<void>)(validChanges);
    await flushPromises();

    const expectedPayload: CreateAdminCourtPayload = {
      name: "New Harbor Court",
      type: "Outdoor",
      hourly_rate: 325,
      status: "unavailable",
      description: "An outdoor court beside the harbor.",
      location: "Cebu Harbor",
      amenities: ["Parking", "Lighting"],
      opening_time: "07:30",
      closing_time: "21:00",
      operating_days: ["Monday"],
    };
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
    expect(harness.createAdminCourt).toHaveBeenCalledWith(expectedPayload);
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(2);

    let tree = renderManagement(managementHooks);
    expect(findElement(tree, (element) => element.type === CourtEditorForm)).toBeDefined();
    expect(textContent(tree)).toContain("Court saved. Refreshing the court list...");
    const pendingEditor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(propsOf(pendingEditor as ReactElement<ElementProps>).isSubmitting).toBe(true);
    const dialog = findElement(tree, (element) => element.type === CourtEditorDialog);
    expect(propsOf(dialog as ReactElement<ElementProps>).dismissalLocked).toBe(true);
    expect(propsOf(dialog as ReactElement<ElementProps>).submitPendingLabel).toBe("Refreshing courts...");
    const pendingForm = renderEditor(
      editorHooks,
      propsOf(pendingEditor as ReactElement<ElementProps>),
    );
    expect(propsOf(findForm(pendingForm))["aria-busy"]).toBe(true);
    expect(textContent(tree)).not.toContain("Court created successfully.");

    refresh.resolve([initialApiCourt, createdApiCourt]);
    await savePromise;
    tree = renderManagement(managementHooks);
    expect(findElement(tree, (element) => element.type === CourtEditorForm)).toBeUndefined();
    expect(textContent(tree)).toContain("Court created successfully.");
    expect(textContent(tree)).toContain("New Harbor Court");
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(2);
  });

  it("sends POST weekdays in Monday-to-Sunday order after unordered checkbox selections", async () => {
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);
    fillEditor(editorHooks, props);

    toggleEditorWeekday(editorHooks, props, "Monday");
    for (const day of ["Sunday", "Wednesday", "Monday", "Friday"]) {
      toggleEditorWeekday(editorHooks, props, day);
    }

    await submitEditorForm(editorHooks, props);

    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
    expect(harness.createAdminCourt).toHaveBeenCalledWith(
      expect.objectContaining({
        operating_days: ["Monday", "Wednesday", "Friday", "Sunday"],
      }),
    );
    expect(harness.updateAdminCourt).not.toHaveBeenCalled();
  });

  it("maps an available editor value to Laravel's available status", async () => {
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);
    const onSave = props.onSave as (changes: Omit<Court, "id">) => Promise<void>;

    await onSave({ ...validChanges, available: true });

    expect(harness.createAdminCourt).toHaveBeenCalledWith(
      expect.objectContaining({ status: "available" }),
    );
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
  });

  it("prevents duplicate POSTs and disables Add Court while creation is pending", async () => {
    const createRequest = deferred<{ status: number; message: string }>();
    harness.createAdminCourt.mockReturnValueOnce(createRequest.promise);
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);
    const onSave = props.onSave as (changes: Omit<Court, "id">) => Promise<void>;

    const firstSave = onSave(validChanges);
    const duplicateSave = onSave(validChanges);
    await duplicateSave;
    let tree = renderManagement(managementHooks);
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
    expect(propsOf(findButton(tree, "Add Court") as ReactElement<ElementProps>).disabled).toBe(true);
    const editor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(propsOf(editor as ReactElement<ElementProps>).isSubmitting).toBe(true);
    const pendingForm = renderEditor(
      editorHooks,
      propsOf(editor as ReactElement<ElementProps>),
    );
    expect(propsOf(findForm(pendingForm))["aria-busy"]).toBe(true);
    const dialog = findElement(tree, (element) => element.type === CourtEditorDialog);
    expect(propsOf(dialog as ReactElement<ElementProps>).submitPendingLabel).toBe("Saving court...");
    expect(textContent(tree)).not.toContain("Court created successfully.");

    createRequest.resolve({ status: 200, message: "Court created" });
    await firstSave;
    tree = renderManagement(managementHooks);
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(2);
    expect(textContent(tree)).toContain("Court created successfully.");
  });

  it("shows Laravel field errors and preserves entered values for correction", async () => {
    harness.createAdminCourt.mockRejectedValueOnce(
      new AdminCourtsApiError("The given data was invalid.", 422, {
        hourly_rate: ["The hourly rate must be at least 0."],
        "amenities.0": ["The selected amenity is invalid."],
      }),
    );
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);
    let formTree = fillEditor(editorHooks, props);
    const form = findForm(formTree);
    const onSubmit = propsOf(form).onSubmit;
    if (typeof onSubmit !== "function") throw new Error("Expected the editor submit handler.");
    await (onSubmit as (event: { preventDefault: () => void }) => Promise<void>)( {
      preventDefault: vi.fn(),
    });

    const managementTree = renderManagement(managementHooks);
    const editor = findElement(managementTree, (element) => element.type === CourtEditorForm);
    expect(editor).toBeDefined();
    const updatedProps = propsOf(editor as ReactElement<ElementProps>);
    expect(updatedProps.serverFieldErrors).toMatchObject({
      pricePerHour: "The hourly rate must be at least 0.",
      amenities: "The selected amenity is invalid.",
    });
    expect(updatedProps.submissionError).toContain("hourly_rate: The hourly rate must be at least 0.");

    formTree = renderEditor(editorHooks, updatedProps);
    const rate = findElement(formTree, (element) => propsOf(element).id === "court-rate");
    expect(propsOf(rate as ReactElement<ElementProps>).value).toBe("325");
    expect(propsOf(rate as ReactElement<ElementProps>)["aria-invalid"]).toBe(true);
    expect(textContent(formTree)).toContain("The hourly rate must be at least 0.");
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
    expect(textContent(managementTree)).not.toContain("Court created successfully.");
  });

  it.each([
    [401, "Your authentication could not be verified. Checking authentication..."],
    [403, "You do not have permission to create courts."],
    [419, "Request denied"],
  ])("keeps the editor open and shows HTTP %i feedback", async (status, expectedMessage) => {
    harness.createAdminCourt.mockRejectedValueOnce(
      new AdminCourtsApiError("Request denied", status),
    );
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);
    const onSave = props.onSave as (changes: Omit<Court, "id">) => Promise<void>;
    await onSave(validChanges);

    const tree = renderManagement(managementHooks);
    expect(findElement(tree, (element) => element.type === CourtEditorForm)).toBeDefined();
    const editor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(propsOf(editor as ReactElement<ElementProps>).submissionError).toBe(expectedMessage);
    expect(textContent(tree)).not.toContain("Court created successfully.");
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(1);
    if (status === 401) expect(harness.refreshUser).toHaveBeenCalledTimes(1);
    else expect(harness.refreshUser).not.toHaveBeenCalled();
  });

  it("does not retry a failed or uncertain POST automatically", async () => {
    harness.createAdminCourt.mockRejectedValueOnce(new TypeError("Network unavailable"));
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);
    const onSave = props.onSave as (changes: Omit<Court, "id">) => Promise<void>;
    await onSave(validChanges);

    const tree = renderManagement(managementHooks);
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(1);
    const dialog = findElement(tree, (element) => element.type === CourtEditorDialog);
    expect(propsOf(dialog as ReactElement<ElementProps>).dismissalLocked).toBe(true);
    expect(textContent(dialog as ReactElement<ElementProps>)).toContain("Refresh court list");
    expect(textContent(tree)).toContain("The request outcome is unclear.");
    expect(textContent(tree)).not.toContain("Court created successfully.");
    const editor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(editor).toBeDefined();
    expect(propsOf(editor as ReactElement<ElementProps>).submissionError).toContain(
      "We could not confirm whether the court was saved.",
    );
    await (propsOf(editor as ReactElement<ElementProps>).onSave as (
      changes: Omit<Court, "id">,
    ) => Promise<void>)(validChanges);
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
  });

  it("checks the complete court list before unlocking an uncertain create retry", async () => {
    harness.createAdminCourt.mockRejectedValueOnce(new TypeError("Network unavailable"));
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);
    await (props.onSave as (changes: Omit<Court, "id">) => Promise<void>)(validChanges);

    harness.getAdminCourts
      .mockResolvedValueOnce([initialApiCourt, createdApiCourt])
      .mockResolvedValueOnce([initialApiCourt, createdApiCourt]);
    const pendingTree = renderManagement(managementHooks);
    const refreshButton = findButton(pendingTree, "Refresh court list");
    createButtonClick(refreshButton)();
    await flushPromises();

    const recoveredTree = renderManagement(managementHooks);
    const editor = findElement(recoveredTree, (element) => element.type === CourtEditorForm);
    expect(textContent(recoveredTree)).toContain("A court with this name was found after checking the complete list.");
    expect(propsOf(editor as ReactElement<ElementProps>).isSubmitLocked).toBe(false);
    expect(propsOf(editor as ReactElement<ElementProps>).submissionError).toContain(
      "A court with this name exists in the complete list.",
    );
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(3);
    expect(harness.getAdminCourts.mock.calls[1]).toEqual([]);
    expect(harness.getAdminCourts).toHaveBeenLastCalledWith({ page: 1, perPage: 15 });
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
  });

  it("shows server failure feedback without automatically retrying creation", async () => {
    harness.createAdminCourt.mockRejectedValueOnce(
      new AdminCourtsApiError("Court service failed.", 500),
    );
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);
    const onSave = props.onSave as (changes: Omit<Court, "id">) => Promise<void>;
    await onSave(validChanges);

    const tree = renderManagement(managementHooks);
    const editor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(propsOf(editor as ReactElement<ElementProps>).submissionError).toBe(
      "Court service failed.",
    );
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(1);
    expect(textContent(tree)).not.toContain("Court created successfully.");
  });

  it("reconciles a failed post-create refresh with GET only and blocks another POST", async () => {
    harness.getAdminCourts
      .mockResolvedValueOnce([initialApiCourt])
      .mockRejectedValueOnce(new Error("Refresh unavailable"))
      .mockResolvedValueOnce([initialApiCourt, createdApiCourt]);
    await loadCourts(managementHooks);
    const { props } = await openCreationEditor(managementHooks);
    const onSave = props.onSave as (changes: Omit<Court, "id">) => Promise<void>;
    await onSave(validChanges);

    let tree = renderManagement(managementHooks);
    expect(textContent(tree)).toContain("The court was saved, but the list could not be refreshed.");
    const editor = findElement(tree, (element) => element.type === CourtEditorForm);
    expect(editor).toBeDefined();
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
    await (propsOf(editor as ReactElement<ElementProps>).onSave as (
      changes: Omit<Court, "id">,
    ) => Promise<void>)(validChanges);
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);

    const refreshButton = findButton(tree, "Refresh court list");
    createButtonClick(refreshButton)();
    await flushPromises();
    tree = renderManagement(managementHooks);
    expect(textContent(tree)).toContain("New Harbor Court");
    expect(textContent(tree)).toContain("Court created successfully.");
    expect(findElement(tree, (element) => element.type === CourtEditorForm)).toBeUndefined();
    expect(harness.getAdminCourts).toHaveBeenCalledTimes(3);
    expect(harness.createAdminCourt).toHaveBeenCalledTimes(1);
  });
});

describe("CourtEditorDialog dismissal and focus", () => {
  let dialogHooks: HookHarness;

  beforeEach(() => {
    vi.resetAllMocks();
    dialogHooks = createHookHarness();
    harness.activeHooks = null;
    harness.useState.mockImplementation((initial: unknown) => {
      const hooks = harness.activeHooks;
      if (!hooks) throw new Error("useState called without an active hook harness.");
      const index = hooks.cursor++;
      if (!(index in hooks.slots)) {
        hooks.slots[index] = typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      }
      const setState = (next: unknown) => {
        const current = hooks.slots[index];
        hooks.slots[index] = typeof next === "function"
          ? (next as (value: unknown) => unknown)(current)
          : next;
      };
      return [hooks.slots[index], setState];
    });
    harness.useEffect.mockImplementation((effect: () => void | (() => void)) => {
      const hooks = harness.activeHooks;
      if (!hooks) throw new Error("useEffect called without an active hook harness.");
      hooks.cursor += 1;
      hooks.effects.push(effect);
    });
    harness.useRef.mockImplementation((initial: unknown) => {
      const hooks = harness.activeHooks;
      if (!hooks) throw new Error("useRef called without an active hook harness.");
      const index = hooks.cursor++;
      if (!(index in hooks.slots)) hooks.slots[index] = { current: initial };
      return hooks.slots[index];
    });
  });

  function makeDialogProps(overrides: Partial<ComponentProps<typeof CourtEditorDialog>> = {}) {
    return {
      open: true,
      dismissalLocked: false,
      dirty: false,
      title: "Add New Court",
      description: "New courts are saved to the shared court listings.",
      isSubmitting: false,
      isSubmitLocked: false,
      submitLabel: "Create Court",
      submitPendingLabel: "Saving court...",
      submitLockedLabel: "Refresh before retrying",
      returnFocusRef: { current: null } as { current: HTMLElement | null },
      onRequestClose: vi.fn(),
      children: null,
      ...overrides,
    } as ComponentProps<typeof CourtEditorDialog>;
  }

  function attachNativeDialog(tree: ReactNode, activeElement?: HTMLElement, fallbackFocus?: HTMLElement) {
    const dialogElement = findElement(tree, (element) => element.type === "dialog");
    if (!dialogElement) throw new Error("Expected the native dialog element.");
    const firstField = { focus: vi.fn(), isConnected: true } as unknown as HTMLElement;
    const nativeDialog = {
      open: false,
      showModal: vi.fn(function (this: { open: boolean }) { this.open = true; }),
      close: vi.fn(function (this: { open: boolean }) { this.open = false; }),
      querySelector: vi.fn(() => firstField),
      ownerDocument: {
        activeElement: activeElement ?? firstField,
        querySelector: vi.fn(() => fallbackFocus ?? null),
      },
    };
    const dialogRef = propsOf(dialogElement).ref as { current: HTMLDialogElement | null };
    dialogRef.current = nativeDialog as unknown as HTMLDialogElement;
    return { nativeDialog, firstField };
  }

  function runEffect(index: number) {
    const effect = dialogHooks.effects[index];
    if (!effect) throw new Error(`Expected dialog effect ${index}.`);
    effect();
  }

  it("routes clean Cancel, Escape, and backdrop dismissal through the same close callback", () => {
    const onRequestClose = vi.fn();
    const props = makeDialogProps({ onRequestClose });
    const tree = renderDialog(dialogHooks, props);
    const { nativeDialog } = attachNativeDialog(tree);
    runEffect(0);
    expect(nativeDialog.showModal).toHaveBeenCalledOnce();

    const cancelButton = findNativeButton(tree, "Cancel");
    const onCancelClick = propsOf(cancelButton as ReactElement<ElementProps>).onClick;
    if (typeof onCancelClick !== "function") throw new Error("Expected the Cancel action.");
    (onCancelClick as () => void)();

    const dialogElement = findElement(tree, (element) => element.type === "dialog");
    const onEscape = propsOf(dialogElement as ReactElement<ElementProps>).onCancel;
    if (typeof onEscape !== "function") throw new Error("Expected the native cancel handler.");
    const preventDefault = vi.fn();
    (onEscape as (event: { preventDefault: () => void }) => void)({ preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();

    const onBackdropClick = propsOf(dialogElement as ReactElement<ElementProps>).onClick;
    if (typeof onBackdropClick !== "function") throw new Error("Expected the backdrop click handler.");
    (onBackdropClick as (event: { target: unknown; currentTarget: unknown }) => void)({
      target: nativeDialog,
      currentTarget: nativeDialog,
    });
    expect(onRequestClose).toHaveBeenCalledTimes(3);
  });

  it("asks before discarding dirty values and restores focus when the user keeps editing", () => {
    const onRequestClose = vi.fn();
    const previouslyFocused = { focus: vi.fn(), isConnected: true } as unknown as HTMLElement;
    const props = makeDialogProps({
      dirty: true,
      onRequestClose,
      children: <div id="preserved-editor-content">Current editor values</div>,
    });
    let tree = renderDialog(dialogHooks, props);
    const { nativeDialog } = attachNativeDialog(tree, previouslyFocused);
    runEffect(0);

    const dialogElement = findElement(tree, (element) => element.type === "dialog");
    const onEscape = propsOf(dialogElement as ReactElement<ElementProps>).onCancel;
    if (typeof onEscape !== "function") throw new Error("Expected the native cancel handler.");
    (onEscape as (event: { preventDefault: () => void }) => void)({ preventDefault: vi.fn() });

    tree = renderDialog(dialogHooks, props);
    expect(textContent(tree)).toContain("Discard unsaved changes?");
    expect(findElement(tree, (element) => propsOf(element).id === "preserved-editor-content")).toBeDefined();
    expect(findElement(tree, (element) => propsOf(element).className === "hidden")).toBeDefined();
    expect(onRequestClose).not.toHaveBeenCalled();
    const keepEditing = findNativeButton(tree, "Keep editing");
    const keepRef = propsOf(keepEditing as ReactElement<ElementProps>).ref as { current: HTMLButtonElement | null };
    const keepButton = { focus: vi.fn() } as unknown as HTMLButtonElement;
    keepRef.current = keepButton;
    runEffect(1);
    expect(keepButton.focus).toHaveBeenCalledOnce();

    const keepHandler = propsOf(keepEditing as ReactElement<ElementProps>).onClick;
    if (typeof keepHandler !== "function") throw new Error("Expected the keep-editing action.");
    (keepHandler as () => void)();
    tree = renderDialog(dialogHooks, props);
    runEffect(1);
    expect(previouslyFocused.focus).toHaveBeenCalledOnce();
    expect(textContent(tree)).not.toContain("Discard unsaved changes?");
    expect(onRequestClose).not.toHaveBeenCalled();

    const cancelButton = findNativeButton(tree, "Cancel");
    const cancelHandler = propsOf(cancelButton as ReactElement<ElementProps>).onClick;
    if (typeof cancelHandler !== "function") throw new Error("Expected the footer Cancel action.");
    (cancelHandler as () => void)();
    tree = renderDialog(dialogHooks, props);
    expect(textContent(tree)).toContain("Discard unsaved changes?");
    const cancelPrompt = findElement(tree, (element) => element.type === "dialog");
    const closePrompt = propsOf(cancelPrompt as ReactElement<ElementProps>).onCancel;
    if (typeof closePrompt !== "function") throw new Error("Expected Escape to dismiss the discard prompt.");
    (closePrompt as (event: { preventDefault: () => void }) => void)({ preventDefault: vi.fn() });
    tree = renderDialog(dialogHooks, props);
    runEffect(1);
    expect(textContent(tree)).not.toContain("Discard unsaved changes?");

    const currentDialog = findElement(tree, (element) => element.type === "dialog");
    const backdropClick = propsOf(currentDialog as ReactElement<ElementProps>).onClick;
    if (typeof backdropClick !== "function") throw new Error("Expected the backdrop handler.");
    (backdropClick as (event: { target: unknown; currentTarget: unknown }) => void)({
      target: nativeDialog,
      currentTarget: nativeDialog,
    });
    tree = renderDialog(dialogHooks, props);
    const discard = findNativeButton(tree, "Discard changes");
    const discardHandler = propsOf(discard as ReactElement<ElementProps>).onClick;
    if (typeof discardHandler !== "function") throw new Error("Expected the discard action.");
    (discardHandler as () => void)();
    expect(onRequestClose).toHaveBeenCalledOnce();
  });

  it("blocks Cancel, Escape, and backdrop dismissal while submission recovery is locked", () => {
    const onRequestClose = vi.fn();
    const props = makeDialogProps({ dismissalLocked: true, dirty: true, onRequestClose });
    const tree = renderDialog(dialogHooks, props);
    const { nativeDialog } = attachNativeDialog(tree);
    runEffect(0);

    const cancelButton = findNativeButton(tree, "Cancel");
    expect(propsOf(cancelButton as ReactElement<ElementProps>).disabled).toBe(true);
    const dialogElement = findElement(tree, (element) => element.type === "dialog");
    const onEscape = propsOf(dialogElement as ReactElement<ElementProps>).onCancel;
    const preventDefault = vi.fn();
    (onEscape as (event: { preventDefault: () => void }) => void)({ preventDefault });
    const onBackdropClick = propsOf(dialogElement as ReactElement<ElementProps>).onClick;
    (onBackdropClick as (event: { target: unknown; currentTarget: unknown }) => void)({
      target: nativeDialog,
      currentTarget: nativeDialog,
    });

    expect(preventDefault).toHaveBeenCalledOnce();
    expect(textContent(tree)).not.toContain("Discard unsaved changes?");
    expect(onRequestClose).not.toHaveBeenCalled();
  });

  it("focuses the first field on open and restores focus to its Add trigger on close", () => {
    const trigger = { focus: vi.fn(), isConnected: true } as unknown as HTMLElement;
    const returnFocusRef = { current: trigger };
    const props = makeDialogProps({ returnFocusRef });
    let tree = renderDialog(dialogHooks, props);
    const { nativeDialog, firstField } = attachNativeDialog(tree, trigger);
    runEffect(0);
    expect(firstField.focus).toHaveBeenCalledOnce();

    tree = renderDialog(dialogHooks, { ...props, open: false });
    runEffect(0);
    expect(nativeDialog.close).toHaveBeenCalledOnce();
    expect(trigger.focus).toHaveBeenCalledOnce();
    expect(returnFocusRef.current).toBeNull();
  });

  it("uses the persistent Add action when the original trigger was removed from the page", () => {
    const removedTrigger = { focus: vi.fn(), isConnected: false } as unknown as HTMLElement;
    const persistentAddButton = { focus: vi.fn(), isConnected: true } as unknown as HTMLElement;
    const returnFocusRef = { current: removedTrigger };
    const props = makeDialogProps({ returnFocusRef });
    let tree = renderDialog(dialogHooks, props);
    const { nativeDialog } = attachNativeDialog(tree, undefined, persistentAddButton);
    runEffect(0);

    tree = renderDialog(dialogHooks, { ...props, open: false });
    runEffect(0);

    expect(nativeDialog.ownerDocument.querySelector).toHaveBeenCalledWith("[data-court-add-trigger]");
    expect(persistentAddButton.focus).toHaveBeenCalledOnce();
    expect(returnFocusRef.current).toBeNull();
  });
});
