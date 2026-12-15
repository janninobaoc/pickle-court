"use client";

import Link from "next/link";
import { useState, useEffect, useRef, type MouseEvent } from "react";
import type { Court } from "../types/court";
import { formatPeso } from "../lib/booking-utils";
import Button from "./button";
import CourtEditorForm from "./court-editor-form";
import CourtEditorDialog from "./court-editor-dialog";
import { mapApiCourt, sortOperatingDays } from "../lib/court-mapper";
import { useAuth } from "@/contexts/auth-context";
import {
  AdminCourtsApiError,
  createAdminCourt,
  getAdminCourts,
  updateAdminCourt,
  type AdminCourtsResult,
} from "../lib/admin-courts-api";
import { AuthApiError } from "../lib/auth-api";
import type { CreateAdminCourtPayload, UpdateAdminCourtPayload } from "../types/court";
import type { CourtEditorFieldErrors } from "./court-editor-form";

type CourtTypeFilter = "All" | "Indoor" | "Outdoor";
type AvailabilityFilter = "All" | "Available" | "Unavailable";
type CourtChanges = Omit<Court, "id">;
type CreationOutcome = "idle" | "saved" | "unknown";
type PageItem = number | "left-ellipsis" | "right-ellipsis";

const COURTS_PER_PAGE = 15;

function getPageItems(currentPage: number, lastPage: number): PageItem[] {
  if (lastPage <= 5) return Array.from({ length: lastPage }, (_, index) => index + 1);
  if (currentPage <= 3) return [1, 2, 3, "right-ellipsis", lastPage];
  if (currentPage >= lastPage - 2) return [1, "left-ellipsis", lastPage - 2, lastPage - 1, lastPage];
  return [1, "left-ellipsis", currentPage - 1, currentPage, currentPage + 1, "right-ellipsis", lastPage];
}

const apiToEditorField: Record<string, keyof CourtEditorFieldErrors> = {
  name: "name",
  description: "description",
  type: "category",
  hourly_rate: "pricePerHour",
  status: "available",
  location: "location",
  amenities: "amenities",
  opening_time: "openingTime",
  closing_time: "closingTime",
  operating_days: "operatingDays",
};

function mapValidationErrors(errors: AdminCourtsApiError["errors"]) {
  const fieldErrors: CourtEditorFieldErrors = {};
  const messages: string[] = [];

  for (const [apiField, fieldMessages] of Object.entries(errors)) {
    const editorField = apiToEditorField[apiField] ?? (
      apiField.startsWith("amenities.") ? "amenities" : undefined
    );
    const validMessages = fieldMessages.filter((message) => message.trim().length > 0);
    if (editorField && validMessages[0]) fieldErrors[editorField] = validMessages[0];
    messages.push(...validMessages.map((message) => `${apiField}: ${message}`));
  }

  return { fieldErrors, message: messages.join(" ") };
}

const weekdayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function mapEditorChangesToPayload(changes: CourtChanges): CreateAdminCourtPayload {
  return {
    name: changes.name,
    type: changes.category,
    hourly_rate: changes.pricePerHour,
    status: changes.available ? "available" : "unavailable",
    description: changes.description,
    location: changes.location,
    amenities: changes.amenities,
    opening_time: changes.openingTime,
    closing_time: changes.closingTime,
    operating_days: sortOperatingDays(changes.operatingDays ?? []).map(
      (day) => weekdayNames[day],
    ),
  };
}

export default function AdminCourtManagement() {
  const [courtPage, setCourtPage] = useState<AdminCourtsResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchRevision, setSearchRevision] = useState(0);
  const [typeFilter, setTypeFilter] = useState<CourtTypeFilter>("All");
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>("All");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCourt, setEditingCourt] = useState<Court | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [successMessage, setSuccessMessage] = useState("");
  const [isSavingCourt, setIsSavingCourt] = useState(false);
  const [isRefreshingCreatedCourts, setIsRefreshingCreatedCourts] = useState(false);
  const [creationOutcome, setCreationOutcome] = useState<CreationOutcome>("idle");
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submissionFieldErrors, setSubmissionFieldErrors] = useState<CourtEditorFieldErrors>({});
  const [refreshCreatedCourtsError, setRefreshCreatedCourtsError] = useState<string | null>(null);
  const [openActionsCourtId, setOpenActionsCourtId] = useState<string | null>(null);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const editorTriggerRef = useRef<HTMLElement | null>(null);
  const createInFlightRef = useRef(false);
  const updateInFlightRef = useRef(false);
  const refreshInFlightRef = useRef(false);
  const creationOutcomeRef = useRef<CreationOutcome>("idle");
  const pendingCreationNameRef = useRef<string | null>(null);
  const requestSequenceRef = useRef(0);
  const searchPendingRef = useRef(false);
  const debouncedSearchRef = useRef("");
  const skipNextLoadRef = useRef(false);
  const { refreshUser } = useAuth();

  useEffect(() => {
    let cancelled = false;
    if (skipNextLoadRef.current) {
      skipNextLoadRef.current = false;
      return () => { cancelled = true; };
    }
    if (searchPendingRef.current) return () => { cancelled = true; };
    const requestSequence = ++requestSequenceRef.current;
    let correctingPage = false;

    async function loadCourts() {
      try {
        const result = await getAdminCourts({
          page: currentPage,
          perPage: COURTS_PER_PAGE,
          search: debouncedSearch,
          type: typeFilter,
          availability: availabilityFilter === "All"
            ? "All"
            : availabilityFilter.toLocaleLowerCase() as "available" | "unavailable",
        });
        result.courts.forEach(mapApiCourt);
        if (cancelled || requestSequence !== requestSequenceRef.current) return;

        if (result.currentPage > result.lastPage) {
          correctingPage = true;
          setCurrentPage(result.lastPage);
          return;
        }

        setCourtPage(result);
        setError(null);
      } catch (err) {
        if (cancelled || requestSequence !== requestSequenceRef.current) return;

        if (err instanceof AdminCourtsApiError) {
          if (err.status === 401) {
            setError("Your authentication could not be verified. Checking authentication...");
            void refreshUser();
            return;
          }

          if (err.status === 403) {
            setError("You do not have permission to manage courts.");
            return;
          }
        }

        setError(
          err instanceof Error
            ? err.message
            : "Failed to load courts."
        );
      } finally {
        if (!correctingPage && !cancelled && requestSequence === requestSequenceRef.current) {
          setIsLoading(false);
        }
      }
    }

    void loadCourts();

    return () => {
      cancelled = true;
    };
  }, [availabilityFilter, currentPage, debouncedSearch, refreshUser, retryCount, searchRevision, typeFilter]);

  useEffect(() => {
    if (!searchPendingRef.current && search === debouncedSearchRef.current) return;

    const timeout = window.setTimeout(() => {
      const normalizedSearch = search.trim();
      searchPendingRef.current = false;
      debouncedSearchRef.current = normalizedSearch;
      setDebouncedSearch(normalizedSearch);
      setSearchRevision((revision) => revision + 1);
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    if (!openActionsCourtId) return;

    function handlePointerDown(event: PointerEvent) {
      if (!actionsMenuRef.current?.contains(event.target as Node)) {
        setOpenActionsCourtId(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenActionsCourtId(null);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openActionsCourtId]);

  const courts = courtPage?.courts.map(mapApiCourt) ?? [];
  const totalCourts = courtPage?.total ?? 0;
  const lastPage = courtPage?.lastPage ?? 1;
  const pageItems = getPageItems(courtPage?.currentPage ?? currentPage, lastPage);
  const filtersActive = Boolean(search.trim() || typeFilter !== "All" || availabilityFilter !== "All");

  function startListRequest() {
    requestSequenceRef.current += 1;
    setIsLoading(true);
    setError(null);
  }

  function openAddForm(event?: MouseEvent<HTMLButtonElement>) {
    if (creationOutcomeRef.current !== "idle") return;
    if (event?.currentTarget) editorTriggerRef.current = event.currentTarget;
    setEditingCourt(null);
    setEditorDirty(false);
    setEditorKey((key) => key + 1);
    setEditorOpen(true);
    setSuccessMessage("");
    setSubmissionError(null);
    setSubmissionFieldErrors({});
  }

  function openEditForm(court: Court, trigger: HTMLButtonElement) {
    if (editorOpen || isSavingCourt || isRefreshingCreatedCourts) return;
    editorTriggerRef.current = trigger;
    setEditingCourt(court);
    setEditorDirty(false);
    setEditorKey((key) => key + 1);
    setEditorOpen(true);
    setSuccessMessage("");
    setSubmissionError(null);
    setSubmissionFieldErrors({});
  }

  function closeEditor() {
    if (isSavingCourt || isRefreshingCreatedCourts || creationOutcomeRef.current !== "idle") return;
    setEditorOpen(false);
    setEditingCourt(null);
    setEditorDirty(false);
  }

  async function refreshCreatedCourtList() {
    if (refreshInFlightRef.current) return;

    refreshInFlightRef.current = true;
    setIsRefreshingCreatedCourts(true);
    setRefreshCreatedCourtsError(null);

    try {
      const outcome = creationOutcomeRef.current;
      let targetPage = 1;
      let matchingCourtFound = false;

      if (outcome === "unknown") {
        const allCourts = await getAdminCourts();
        const pendingName = pendingCreationNameRef.current?.trim().toLocaleLowerCase();
        const matchingIndex = pendingName
          ? allCourts.findIndex((court) => court.name.trim().toLocaleLowerCase() === pendingName)
          : -1;
        matchingCourtFound = matchingIndex >= 0;
        if (matchingCourtFound) targetPage = Math.floor(matchingIndex / COURTS_PER_PAGE) + 1;
      }

      const requestSequence = ++requestSequenceRef.current;
      const result = await getAdminCourts({ page: targetPage, perPage: COURTS_PER_PAGE });
      result.courts.forEach(mapApiCourt);
      if (requestSequence !== requestSequenceRef.current) return;

      skipNextLoadRef.current = true;
      setCourtPage(result);
      setSearch("");
      setDebouncedSearch("");
      debouncedSearchRef.current = "";
      searchPendingRef.current = false;
      setSearchRevision((revision) => revision + 1);
      setTypeFilter("All");
      setAvailabilityFilter("All");
      setCurrentPage(targetPage);

      creationOutcomeRef.current = "idle";
      setCreationOutcome("idle");
      setRefreshCreatedCourtsError(null);
      setSubmissionError(
        outcome === "unknown" && matchingCourtFound
          ? "A court with this name exists in the complete list. Review it before submitting again."
          : null,
      );
      setSubmissionFieldErrors({});

      if (outcome === "saved") {
        setEditorOpen(false);
        setEditingCourt(null);
        setEditorDirty(false);
        setSuccessMessage("Court created successfully.");
      } else {
        setSuccessMessage(
          matchingCourtFound
            ? "A court with this name was found after checking the complete list. Review it before submitting again."
            : "The complete court list was checked. Review it before submitting again.",
        );
      }
    } catch (err) {
      const courtWasSaved = creationOutcomeRef.current === "saved";
      if (err instanceof AdminCourtsApiError && err.status === 401) {
        setRefreshCreatedCourtsError(
          courtWasSaved
            ? "The court was saved, but your authentication could not be confirmed before the list could refresh. Sign in again, then retry the list refresh."
            : "Your authentication could not be confirmed before the court list could be verified. Checking authentication; retry the list refresh before submitting again.",
        );
        void refreshUser();
      } else if (err instanceof AdminCourtsApiError && err.status === 403) {
        setRefreshCreatedCourtsError(
          courtWasSaved
            ? "The court was saved, but you do not have permission to refresh the court list."
            : "You do not have permission to verify the court list. Contact an administrator before submitting again.",
        );
      } else {
        setRefreshCreatedCourtsError(
          courtWasSaved
            ? "The court was saved, but the list could not be refreshed. Retry the list refresh; do not submit the court again."
            : "The request outcome is unclear and the court list could not be refreshed. Retry the list refresh before deciding whether to submit again.",
        );
      }
    } finally {
      refreshInFlightRef.current = false;
      setIsRefreshingCreatedCourts(false);
    }
  }

  async function saveCourt(changes: CourtChanges) {
    if (editingCourt) {
      if (updateInFlightRef.current) return;

      updateInFlightRef.current = true;
      setIsSavingCourt(true);
      setSubmissionError(null);
      setSubmissionFieldErrors({});
      setSuccessMessage("");

      const payload: UpdateAdminCourtPayload = mapEditorChangesToPayload(changes);

      try {
        const response = await updateAdminCourt(editingCourt.id, payload);
        mapApiCourt(response.data);
        setEditorOpen(false);
        setEditingCourt(null);
        setEditorDirty(false);
        setSuccessMessage("Court updated successfully.");
        setIsLoading(true);
        setRetryCount((count) => count + 1);
      } catch (err) {
        if (err instanceof AdminCourtsApiError) {
          if (err.status === 401) {
            setSubmissionError("Your authentication could not be verified. Checking authentication...");
            void refreshUser();
          } else if (err.status === 403) {
            setSubmissionError("You do not have permission to update courts.");
          } else if (err.status === 422) {
            const validation = mapValidationErrors(err.errors);
            setSubmissionFieldErrors(validation.fieldErrors);
            setSubmissionError(validation.message || err.message);
          } else {
            setSubmissionError(err.message);
          }
        } else if (err instanceof AuthApiError) {
          if (err.status === 401) {
            setSubmissionError("Your authentication could not be verified. Checking authentication...");
            void refreshUser();
          } else {
            setSubmissionError(err.message);
          }
        } else {
          setSubmissionError(
            err instanceof Error
              ? `Could not update the court: ${err.message}. Review the court list before trying again.`
              : "Could not confirm whether the court was updated. Review the court list before trying again.",
          );
        }
      } finally {
        updateInFlightRef.current = false;
        setIsSavingCourt(false);
      }
      return;
    }

    if (createInFlightRef.current || creationOutcomeRef.current !== "idle") return;

    createInFlightRef.current = true;
    setIsSavingCourt(true);
    setSubmissionError(null);
    setSubmissionFieldErrors({});
    setRefreshCreatedCourtsError(null);
    setSuccessMessage("");

    const payload: CreateAdminCourtPayload = mapEditorChangesToPayload(changes);
    pendingCreationNameRef.current = payload.name;

    try {
      await createAdminCourt(payload);
      creationOutcomeRef.current = "saved";
      setCreationOutcome("saved");
      await refreshCreatedCourtList();
    } catch (err) {
      if (err instanceof AdminCourtsApiError) {
        if (err.status === 401) {
          setSubmissionError("Your authentication could not be verified. Checking authentication...");
          void refreshUser();
        } else if (err.status === 403) {
          setSubmissionError("You do not have permission to create courts.");
        } else if (err.status === 422) {
          const validation = mapValidationErrors(err.errors);
          setSubmissionFieldErrors(validation.fieldErrors);
          setSubmissionError(validation.message || err.message);
        } else {
          setSubmissionError(err.message);
        }
      } else if (err instanceof AuthApiError) {
        if (err.status === 401) {
          setSubmissionError("Your authentication could not be verified. Checking authentication...");
          void refreshUser();
          return;
        }
        setSubmissionError(err.message);
      } else {
        creationOutcomeRef.current = "unknown";
        setCreationOutcome("unknown");
        setSubmissionError("We could not confirm whether the court was saved. Refresh the court list before deciding whether to submit again.");
      }
    } finally {
      createInFlightRef.current = false;
      setIsSavingCourt(false);
    }
  }

  function resetFilters() {
    startListRequest();
    setCurrentPage(1);
    if (search) {
      searchPendingRef.current = true;
      setSearch("");
    } else {
      searchPendingRef.current = false;
      debouncedSearchRef.current = "";
      setDebouncedSearch("");
      setSearchRevision((revision) => revision + 1);
    }
    setTypeFilter("All");
    setAvailabilityFilter("All");
  }

  function changePage(nextPage: number) {
    const resolvedCurrentPage = courtPage?.currentPage ?? currentPage;
    if (nextPage < 1 || nextPage > lastPage || nextPage === resolvedCurrentPage || isLoading) return;
    startListRequest();
    setCurrentPage(nextPage);
  }

  function changeSearch(value: string) {
    startListRequest();
    searchPendingRef.current = true;
    setSearch(value);
    if (currentPage !== 1) setCurrentPage(1);
  }

  function changeTypeFilter(value: CourtTypeFilter) {
    startListRequest();
    setCurrentPage(1);
    setTypeFilter(value);
  }

  function changeAvailabilityFilter(value: AvailabilityFilter) {
    startListRequest();
    setCurrentPage(1);
    setAvailabilityFilter(value);
  }

  const creationRecoveryNotice = creationOutcome !== "idle" ? (
    <div role="alert" aria-live="assertive" className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <p>
        {refreshCreatedCourtsError ?? (
          creationOutcome === "saved"
            ? "Court saved. Refreshing the court list..."
            : "The request outcome is unclear. Refresh the court list before deciding whether to submit again."
        )}
      </p>
      <Button
        type="button"
        variant="secondary"
        disabled={isRefreshingCreatedCourts}
        onClick={() => void refreshCreatedCourtList()}
        className="shrink-0"
      >
        {isRefreshingCreatedCourts ? "Refreshing..." : "Refresh court list"}
      </Button>
    </div>
  ) : null;

  return (
    <div className="min-w-0 space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Court Management</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted">
            Manage your court inventory, availability, and hourly rates.
          </p>
        </div>
        <Button
          type="button"
          disabled={isLoading || Boolean(error) || editorOpen || isSavingCourt || isRefreshingCreatedCourts || creationOutcome !== "idle"}
          onClick={openAddForm}
          data-court-add-trigger
          className="min-h-10 shrink-0 rounded-full px-5 before:mr-2 before:content-['+']"
        >
          Add Court
        </Button>
      </header>

      {successMessage && (
        <p role="status" aria-live="polite" className="rounded-xl border border-primary/20 bg-[#f1f7e9] px-4 py-3 text-sm font-medium text-primary">
          {successMessage}
        </p>
      )}

      {isLoading && !courtPage ? (
        <section aria-label="Loading courts" className="overflow-hidden rounded-xl border border-border bg-white p-3 sm:p-4">
          <p className="sr-only">Loading courts...</p>
          <div className="mb-3 h-9 animate-pulse rounded-lg bg-[#f0f4f1]" />
          <div className="space-y-1">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="grid min-h-14 grid-cols-3 items-center gap-3 border-b border-border px-2 sm:grid-cols-6">
                <span className="h-3 animate-pulse rounded bg-[#eef2ee]" />
                <span className="hidden h-3 animate-pulse rounded bg-[#eef2ee] sm:block" />
                <span className="h-3 animate-pulse rounded bg-[#eef2ee]" />
                <span className="hidden h-3 animate-pulse rounded bg-[#eef2ee] sm:block" />
                <span className="h-3 animate-pulse rounded bg-[#eef2ee]" />
                <span className="hidden h-3 animate-pulse rounded bg-[#eef2ee] sm:block" />
              </div>
            ))}
          </div>
        </section>
      ) : error ? (
        <section role="alert" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              setError(null);
              setRetryCount((count) => count + 1);
            }}
            className="min-h-10 rounded-full border border-border px-4 text-sm font-semibold text-primary hover:bg-[#f0f4f1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Retry
          </button>
        </section>
      ) : (
        <>
          <section aria-label="Court filters" className="grid gap-3 rounded-xl border border-border bg-white p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(0,1fr)_10rem_10rem]">
            <div className="relative min-w-0 sm:col-span-2 xl:col-span-1">
              <label htmlFor="admin-court-search" className="sr-only">Search courts</label>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted">
                <circle cx="10.8" cy="10.8" r="6.3" stroke="currentColor" strokeWidth="1.6" />
                <path d="m15.5 15.5 4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              <input
                id="admin-court-search"
                type="search"
                value={search}
                onChange={(event) => changeSearch(event.target.value)}
                placeholder="Search courts..."
                className="min-h-10 w-full rounded-lg border border-border bg-white py-2 pl-10 pr-3 text-sm text-foreground outline-none placeholder:text-muted/70 transition focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15"
              />
            </div>
            <div>
              <label htmlFor="admin-court-type" className="sr-only">Court type</label>
              <select id="admin-court-type" value={typeFilter} onChange={(event) => changeTypeFilter(event.target.value as CourtTypeFilter)} className="min-h-10 w-full rounded-lg border border-border bg-[#f8faf7] px-3 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15">
                <option value="All">All court types</option>
                <option value="Indoor">Indoor</option>
                <option value="Outdoor">Outdoor</option>
              </select>
            </div>
            <div>
              <label htmlFor="admin-court-availability" className="sr-only">Availability</label>
              <select id="admin-court-availability" value={availabilityFilter} onChange={(event) => changeAvailabilityFilter(event.target.value as AvailabilityFilter)} className="min-h-10 w-full rounded-lg border border-border bg-[#f8faf7] px-3 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15">
                <option value="All">Any availability</option>
                <option value="Available">Available</option>
                <option value="Unavailable">Unavailable</option>
              </select>
            </div>
            {(search || typeFilter !== "All" || availabilityFilter !== "All") && (
              <button type="button" onClick={resetFilters} className="min-h-10 rounded-lg px-3 text-left text-sm font-semibold text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:col-span-2 xl:col-span-3 xl:justify-self-end">
                Reset filters
              </button>
            )}
          </section>

          <CourtEditorDialog
            open={editorOpen}
            dismissalLocked={isSavingCourt || isRefreshingCreatedCourts || creationOutcome !== "idle"}
            dirty={editorDirty}
            title={editingCourt ? "Edit Court" : "Add New Court"}
            description={editingCourt
              ? "Changes are saved to the shared court listings."
              : "New courts are saved to the shared court listings."}
            isSubmitting={isSavingCourt || isRefreshingCreatedCourts}
            isSubmitLocked={creationOutcome !== "idle"}
            submitLabel={editingCourt ? "Save Changes" : "Create Court"}
            submitPendingLabel={isRefreshingCreatedCourts ? "Refreshing courts..." : "Saving court..."}
            submitLockedLabel={creationOutcome === "saved" ? "Court saved" : "Refresh before retrying"}
            returnFocusRef={editorTriggerRef}
            onRequestClose={closeEditor}
          >
            {creationRecoveryNotice}
            {editorOpen && (
              <CourtEditorForm
                key={editorKey}
                initialCourt={editingCourt}
                onSave={saveCourt}
                onDirtyChange={setEditorDirty}
                isSubmitting={isSavingCourt || isRefreshingCreatedCourts}
                isSubmitLocked={creationOutcome !== "idle"}
                submissionError={submissionError}
                serverFieldErrors={submissionFieldErrors}
              />
            )}
          </CourtEditorDialog>

          <section aria-label="Courts table" aria-busy={isLoading} className="overflow-hidden rounded-xl border border-border bg-white">
            {isLoading ? (
              <div role="status" aria-label="Loading courts" className="animate-pulse p-3 sm:p-4">
                <span className="sr-only">Loading courts...</span>
                <div className="mb-3 h-8 rounded-lg bg-[#f1f4f1]" />
                {Array.from({ length: COURTS_PER_PAGE }, (_, index) => (
                  <div key={index} aria-hidden="true" className="flex h-11 items-center gap-4 border-b border-border px-3">
                    <span className="h-2.5 w-16 rounded bg-[#e9efeb]" />
                    <span className="h-2.5 w-24 rounded bg-[#e9efeb]" />
                    <span className="h-2.5 w-20 rounded bg-[#e9efeb]" />
                    <span className="h-2.5 w-28 rounded bg-[#e9efeb]" />
                  </div>
                ))}
              </div>
            ) : courts.length ? (
              <div className="max-w-full overflow-x-auto p-2.5 sm:p-3">
                <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
                  <caption className="sr-only">Court list with type, hourly rate, availability, operating hours, and actions</caption>
                  <thead className="bg-[#f0f4f1] text-[10px] uppercase tracking-wide text-[#53645d]">
                    <tr>
                      <th scope="col" className="rounded-l-lg px-3 py-3 font-semibold">Court</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Type</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Hourly rate</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Availability</th>
                      <th scope="col" className="px-3 py-3 font-semibold">Operating hours</th>
                      <th scope="col" className="rounded-r-lg px-3 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {courts.map((court) => {
                      const isMenuOpen = openActionsCourtId === court.id;

                      return (
                        <tr key={court.id} className="text-foreground transition-colors hover:bg-[#fbfcfa]">
                          <td className="px-3 py-4">
                            <p className="font-semibold text-primary">{court.name}</p>
                            <p className="mt-1 text-xs font-normal text-muted">{court.location}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-muted">{court.category}</td>
                          <td className="whitespace-nowrap px-3 py-4 font-medium">{formatPeso(court.pricePerHour)} / hr</td>
                          <td className="whitespace-nowrap px-3 py-4">
                            <span className={`inline-flex min-h-6 min-w-20 items-center rounded-full px-2.5 py-1 text-xs font-medium ${court.available ? "bg-[#e5f5ec] text-[#087a4f]" : "bg-[#edf0ee] text-[#66736d]"}`}>
                              {court.available ? "Available" : "Unavailable"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-xs text-muted">{court.operatingHours}</td>
                          <td className="whitespace-nowrap px-3 py-4">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={editorOpen || isSavingCourt || isRefreshingCreatedCourts}
                                onClick={(event) => openEditForm(court, event.currentTarget)}
                                className="min-h-9 rounded-md px-2.5 text-xs font-semibold text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Edit
                              </button>
                              {/* <div ref={isMenuOpen ? actionsMenuRef : null} className="relative">
                                <button
                                  type="button"
                                  aria-label={`More actions for ${court.name}`}
                                  aria-haspopup="menu"
                                  aria-expanded={isMenuOpen}
                                  onClick={() => setOpenActionsCourtId(isMenuOpen ? null : court.id)}
                                  className="flex min-h-9 min-w-9 items-center justify-center rounded-md text-muted hover:bg-[#f0f4f1] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                                >
                                  <span aria-hidden="true" className="text-lg leading-none">···</span>
                                </button>
                                <div role="menu" aria-label={`Actions for ${court.name}`} hidden={!isMenuOpen} className="absolute right-0 top-full z-20 mt-1 min-w-36 rounded-lg border border-border bg-white p-1 shadow-lg">
                                    <Link
                                      role="menuitem"
                                      href={`/courts/${court.id}`}
                                      onClick={() => setOpenActionsCourtId(null)}
                                      className="flex min-h-9 items-center rounded-md px-3 text-sm text-foreground hover:bg-[#f0f4f1] focus-visible:outline-2 focus-visible:outline-primary"
                                    >
                                      View court
                                    </Link>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled
                                    title="Court deletion is not available from this page."
                                    className="flex min-h-9 w-full items-center rounded-md px-3 text-left text-sm text-muted disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div> */}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-5 py-12 text-center">
                <h2 className="text-lg font-bold text-foreground">{filtersActive ? "No courts match these filters" : "No courts yet"}</h2>
                <p className="mt-2 text-sm text-muted">
                  {filtersActive ? "Try another search or update your filters." : "Add a court to start managing your facility inventory."}
                </p>
                {filtersActive ? (
                  <button type="button" onClick={resetFilters} className="mt-4 min-h-9 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                    Reset filters
                  </button>
                ) : (
                  <Button type="button" onClick={openAddForm} data-court-add-trigger className="mt-4">Add court</Button>
                )}
              </div>
            )}
            <div className="flex flex-col gap-3 border-t border-border px-4 py-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p aria-live="polite">
                {isLoading
                  ? "Loading courts..."
                  : `Showing ${courtPage?.from ?? 0}–${courtPage?.to ?? 0} of ${totalCourts} courts`}
              </p>
              <nav aria-label="Court pagination" className="flex items-center gap-1 self-end sm:self-auto">
                <button
                  type="button"
                  aria-label="Previous page"
                  onClick={() => changePage((courtPage?.currentPage ?? currentPage) - 1)}
                  disabled={isLoading || (courtPage?.currentPage ?? currentPage) <= 1}
                  className="grid size-8 place-items-center rounded-lg text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ‹
                </button>
                {pageItems.map((item, index) => typeof item === "number" ? (
                  <button
                    key={item}
                    type="button"
                    aria-label={`Page ${item}`}
                    aria-current={item === (courtPage?.currentPage ?? currentPage) ? "page" : undefined}
                    onClick={() => changePage(item)}
                    disabled={isLoading}
                    className={`grid size-8 place-items-center rounded-lg text-[10px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:cursor-wait ${item === (courtPage?.currentPage ?? currentPage) ? "bg-[#e6f0e9] font-semibold text-primary" : "text-foreground hover:bg-primary/5"}`}
                  >
                    {item}
                  </button>
                ) : <span key={`${item}-${index}`} aria-hidden="true" className="px-1 text-xs text-muted">…</span>)}
                <button
                  type="button"
                  aria-label="Next page"
                  onClick={() => changePage((courtPage?.currentPage ?? currentPage) + 1)}
                  disabled={isLoading || (courtPage?.currentPage ?? currentPage) >= lastPage}
                  className="grid size-8 place-items-center rounded-lg text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ›
                </button>
              </nav>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
