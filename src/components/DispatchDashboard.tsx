import { useEffect, useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  ClipboardList,
  Clock3,
  Grid2X2,
  LayoutDashboard,
  MapPin,
  Monitor,
  MoreHorizontal,
  Navigation,
  Package,
  Plus,
  Route as RouteIcon,
  Search,
  Smartphone,
  Sparkles,
  Truck as TruckIcon,
  Users,
  Warehouse,
  X,
} from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { assignJob, autoDispatch } from "@/lib/autoScheduler";
import {
  DEPOT,
  DEMO_DATE,
  markLoaded,
  nextStatus,
  orderedJobs,
  type Job,
  type JobType,
  type Truck,
} from "@/lib/dispatchTypes";
import { formatMinutes, legMetrics, routeMetrics } from "@/lib/geoMath";
import { cityPresets, initialJobs, initialTrucks } from "@/lib/mockData";
import { RoutePlot } from "./RoutePlot";

export type SearchState = {
  tab: string;
  role: string;
  installer: string;
  mobileTab: string;
  date: string;
  q: string;
};

const tabs = [
  { id: "dispatch", label: "Dispatch Board", icon: LayoutDashboard },
  { id: "routes", label: "Coordinate Routes", icon: RouteIcon },
  { id: "loads", label: "Morning Truck Loads", icon: Package },
  { id: "fleet", label: "Crew & Fleet", icon: Users },
];

function demoJobsForDate(date: string): Job[] {
  return initialJobs.map((job) => ({ ...job, scheduledDate: date }));
}

function Pick({
  value,
  onChange,
  label,
  options,
  placeholder = "Select",
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  options: { value: string; label: string }[];
  placeholder?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem value={option.value} key={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function TypeBadge({ type }: { type: JobType }) {
  return (
    <span className={`badge ${type.toLowerCase()}`}>
      {type === "Installation" ? (
        <Grid2X2 size={11} />
      ) : type === "Delivery" ? (
        <TruckIcon size={12} />
      ) : (
        <CircleHelp size={12} />
      )}
      {type === "Installation" ? "Install" : type}
    </span>
  );
}

const initials = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .join("");

function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <CircleCheck size={26} />
      <strong>{children}</strong>
      <p>You’re all set for this day.</p>
    </div>
  );
}

export function DispatchDashboard({
  search,
  updateSearch,
}: {
  search: SearchState;
  updateSearch: (patch: Partial<SearchState>) => void;
}) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(search.date) && Number.isFinite(Date.parse(search.date))
    ? search.date
    : DEMO_DATE;

  const [jobs, setJobs] = useState<Job[]>(() => demoJobsForDate(date));
  const [trucks, setTrucks] = useState<Truck[]>(initialTrucks);
  const [newOpen, setNewOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [loadedDate, setLoadedDate] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});

  useEffect(() => setHydrated(true), []);

  useEffect(() => {
    let cancelled = false;
    setLoadedDate(null);

    fetch(`/api/dispatch?date=${encodeURIComponent(date)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(await response.text());
        return response.json() as Promise<{ jobs: Job[]; trucks: Truck[] }>;
      })
      .then((data) => {
        if (cancelled) return;
        setJobs(data.jobs);
        setTrucks(data.trucks);
        setLoadedDate(date);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error(error);
        setJobs(demoJobsForDate(date));
        setTrucks(initialTrucks);
        setLoadedDate(date);
        setNotice("SQLite unavailable. Showing local demo data.");
      });

    return () => {
      cancelled = true;
    };
  }, [date]);

  useEffect(() => {
    if (!hydrated || loadedDate !== date) return;

    const timer = window.setTimeout(() => {
      fetch(`/api/dispatch?date=${encodeURIComponent(date)}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobs, trucks }),
      }).catch((error) => {
        console.error(error);
        setNotice("Changes could not be saved to SQLite.");
      });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [jobs, trucks, date, hydrated, loadedDate]);

  const tab = tabs.some((item) => item.id === search.tab)
    ? search.tab
    : "dispatch";
  const mobile = search.role === "installer";
  const installer =
    trucks.find((truck) => truck.id === search.installer) ?? trucks[0]!;

  const dayJobs = jobs.filter((job) => job.scheduledDate === date);
  const unassigned = dayJobs.filter((job) => !job.assignedTruckId);
  const assigned = dayJobs.filter((job) => job.assignedTruckId);
  const totalHours = assigned.reduce(
    (sum, job) => sum + job.estimatedManHours,
    0,
  );
  const capacity = trucks.reduce(
    (sum, truck) =>
      sum + (truck.status === "Available" ? truck.dailyCapacityHours : 0),
    0,
  );
  const active = trucks.filter(
    (truck) => truck.status === "Available" && truck.dailyCapacityHours > 0,
  ).length;

  const distance = trucks.reduce(
    (sum, truck) =>
      sum + routeMetrics(orderedJobs(jobs, truck.id, date)).km,
    0,
  );
  const currentJob = jobs.find((job) => job.id === selected);
  const myJobs = orderedJobs(jobs, installer.id, date);

  const notify = (text: string) => setNotice(text);

  const assign = (job: Job, truckId: string) => {
    const result = assignJob(
      jobs,
      trucks,
      job.id,
      truckId === "none" ? null : truckId,
    );

    if (result.error) {
      notify(result.error);
      return;
    }

    setJobs(result.jobs);
    notify(
      truckId === "none"
        ? "Job returned to the queue."
        : `Job assigned to ${trucks.find((truck) => truck.id === truckId)?.name}.`,
    );
  };

  const loadTruck = (truck: Truck, loaded: boolean) => {
    setJobs((previous) => markLoaded(previous, truck.id, date, loaded));
    notify(
      loaded
        ? `Truck ${truck.truckNumber} marked loaded.`
        : `Truck ${truck.truckNumber} load confirmation cleared.`,
    );
  };

  const auto = () => {
    const result = autoDispatch(jobs, trucks, date);
    const remaining = result.filter(
      (job) => job.scheduledDate === date && !job.assignedTruckId,
    ).length;

    setJobs(result);
    notify(
      `${unassigned.length - remaining} jobs assigned. ${remaining
        ? `${remaining} remain — review available hours and load capacity.`
        : "All jobs have a truck. Routes are ready to review."}`,
    );
  };

  const changeDate = (delta: number) => {
    const selectedDate = new Date(`${date}T12:00:00Z`);
    selectedDate.setUTCDate(selectedDate.getUTCDate() + delta);
    updateSearch({ date: selectedDate.toISOString().slice(0, 10) });
  };

  const niceDate = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-CA", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

  const truckOptions = [
    { value: "none", label: "Unassigned" },
    ...trucks.map((truck) => ({
      value: truck.id,
      label: `Truck ${String(truck.truckNumber).padStart(2, "0")} · ${truck.name}`,
    })),
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Boxes size={23} />
          </div>
          <div>Cabinet<span>Dispatch</span></div>
          <span className="brand-divider" />
          <span className="workspace-name">CALGARY OPERATIONS</span>
        </div>
        <div className="topbar-right">
          <div className="role-switch" aria-label="View mode">
            <button
              className={!mobile ? "active" : ""}
              onClick={() => updateSearch({ role: "scheduler" })}
            >
              <Monitor size={14} /> Scheduler
            </button>
            <button
              className={mobile ? "active" : ""}
              onClick={() => updateSearch({ role: "installer" })}
            >
              <Smartphone size={14} /> Installer
            </button>
          </div>
          <span className="demo-pill">
            <i /> Demo workspace
          </span>
          <div className="profile-avatar">TS</div>
        </div>
      </header>
      {!mobile && (
        <aside className="sidebar">
          <div className="sidebar-label">WORKSPACE</div>
          <nav>
            {tabs.map((tabItem) => (
              <button
                key={tabItem.id}
                className={
                  tab === tabItem.id ? "nav-item active" : "nav-item"
                }
                onClick={() => updateSearch({ tab: tabItem.id })}
              >
                <tabItem.icon size={18} />
                <span>{tabItem.label}</span>
                {tabItem.id === "dispatch" && (
                  <span className="nav-count">{unassigned.length}</span>
                )}
              </button>
            ))}
          </nav>
          <div className="sidebar-depot">
            <div className="depot-top">
              <Warehouse size={19} />
              <span>Calgary SE Depot</span>
              <i />
            </div>
            <p>51.0048° N, 113.9876° W</p>
            <span>All routes start & end here</span>
          </div>
          <div className="sidebar-bottom">
            <div className="local-note">
              <span className="local-dot" /> Local demo data
            </div>
            <p>Changes reset when you refresh.</p>
            <button
              onClick={() =>
                notify(
                  "This demo uses coordinate estimates at 50 km/h with a 1.3 road factor. Routes return to the Calgary SE depot. No live traffic or mapping services.",
                )
              }
            >
              <CircleHelp size={16} /> Workspace guide{" "}
              <ArrowUpRight size={14} />
            </button>
          </div>
        </aside>
      )}
      <main className={mobile ? "installer-main" : "scheduler-main"}>
        {mobile ? (
          <>
            <div className="installer-toolbar">
              <div>
                <span className="eyebrow">FIELD VIEW</span>
                <h2>Your day, on the road.</h2>
              </div>
              <Pick
                value={installer.id}
                onChange={(value) => updateSearch({ installer: value })}
                label="Impersonate installer"
                options={trucks.map((truck) => ({
                  value: truck.id,
                  label: `${truck.name} · Truck ${truck.truckNumber}`,
                }))}
              />
              <input
                type="date"
                aria-label="Installer schedule date"
                value={date}
                onChange={(event) => updateSearch({ date: event.target.value })}
              />
            </div>
            <div className="phone-frame">
              <div className="phone-top">
                <span>CALGARY OPERATIONS</span>
                <span className="badge neutral">
                  Truck {String(installer.truckNumber).padStart(2, "0")}
                </span>
                <h1>Hi, {installer.name.split(" ")[0]}.</h1>
                <p>{niceDate}</p>
              </div>
              <div className="phone-content">
                {search.mobileTab === "load" ? (
                  <>
                    <h2>Morning load</h2>
                    <p className="muted">
                      Load last stop first. Check each package at the depot.
                    </p>
                    <div className="mobile-summary">
                      <Package size={22} />
                      <div>
                        <strong>
                          {myJobs.reduce((sum, job) => sum + job.loadUnits, 0)}{" "}
                          cabinet units
                        </strong>
                        <p>of {installer.maxLoadUnits} truck capacity</p>
                      </div>
                    </div>
                    {!myJobs.length ? (
                      <Empty>No packages to load</Empty>
                    ) : (
                      <>
                        {[...myJobs]
                          .reverse()
                          .map((job) => (
                            <label className="load-check" key={job.id}>
                              <input
                                type="checkbox"
                                checked={
                                  checks[job.id] ?? job.status !== "Scheduled"
                                }
                                onChange={(event) =>
                                  setChecks({
                                    ...checks,
                                    [job.id]: event.target.checked,
                                  })
                                }
                              />
                              <div>
                                <strong>{job.clientName}</strong>
                                <p>Stop {job.sequenceOrder} · {job.loadUnits} units</p>
                              </div>
                              <TypeBadge type={job.type} />
                            </label>
                          ))}
                        <button
                          className="primary-button mobile-action"
                          disabled={!myJobs.every(
                            (job) => checks[job.id] ?? job.status !== "Scheduled",
                          )}
                          onClick={() => loadTruck(installer, true)}
                        >
                          <CheckCheck size={18} /> Confirm Load Complete
                        </button>
                      </>
                    )}
                  </>
                ) : search.mobileTab === "details" ? (
                  <>
                    <h2>Job details</h2>
                    <p className="muted">
                      Choose a stop to view site notes and add a field note.
                    </p>
                    {myJobs.map((job) => (
                      <button
                        className="mobile-job-picker"
                        key={job.id}
                        onClick={() => setSelected(job.id)}
                      >
                        <span className="stop-index">{job.sequenceOrder}</span>
                        <div>
                          <strong>{job.clientName}</strong>
                          <p>{job.address}</p>
                        </div>
                        <ChevronRight size={18} />
                      </button>
                    ))}
                    {!myJobs.length && <Empty>No jobs assigned</Empty>}
                  </>
                ) : (
                  <>
                    <div className="mobile-heading">
                      <h2>My route today</h2>
                      <span className="badge neutral">{myJobs.length} stops</span>
                    </div>
                    <div className="mobile-summary">
                      <RouteIcon size={23} />
                      <div>
                        <strong>
                          {routeMetrics(myJobs).km.toFixed(0)} km{" "}
                          <span>·</span> {formatMinutes(routeMetrics(myJobs).minutes)}
                        </strong>
                        <p>
                          {myJobs.reduce((sum, job) => sum + job.estimatedManHours, 0)}h on site · includes depot return
                        </p>
                      </div>
                    </div>
                    {myJobs.map((job, index) => {
                      const leg = legMetrics(job, myJobs[index - 1] ?? DEPOT);
                      return (
                        <div className="timeline-stop" key={job.id}>
                          <div className="timeline-marker">
                            {job.status === "Completed" ? <Check size={16} /> : index + 1}
                          </div>
                          <div className="mobile-stop">
                            <div className="card-meta">
                              <TypeBadge type={job.type} />
                              <span
                                className={`status-text ${
                                  job.status === "Completed" ? "complete" : ""
                                }`}
                              >
                                {job.status}
                              </span>
                            </div>
                            <button
                              className="job-name-link"
                              onClick={() => setSelected(job.id)}
                            >
                              {job.clientName}
                              <ChevronRight size={16} />
                            </button>
                            <p>{job.address}</p>
                            <span className="city-line">
                              <MapPin size={12} />
                              {job.city}
                            </span>
                            <div className="stop-stats">
                              <span>
                                <Navigation size={13} />
                                {leg.km.toFixed(1)} km · {formatMinutes(leg.minutes)}
                              </span>
                              <span>
                                <Clock3 size={13} />
                                {job.estimatedManHours}h
                              </span>
                            </div>
                            <button
                              className={`mobile-action ${
                                job.status === "Completed" ? "outline-button" : "primary-button"
                              }`}
                              disabled={job.status === "Completed"}
                              onClick={() =>
                                setJobs((previous) =>
                                  previous.map((item) =>
                                    item.id === job.id
                                      ? { ...item, status: nextStatus(item.status) }
                                      : item,
                                  )
                                )
                              }
                            >
                              {job.status === "Completed" ? (
                                <CheckCheck size={17} />
                              ) : (
                                <ArrowRight size={17} />
                              )}{" "}
                              {job.status === "Completed"
                                ? "Job Completed"
                                : job.status === "En Route"
                                ? "Arrived / Working"
                                : job.status === "In Progress"
                                ? "Complete Job"
                                : "Start Drive"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {!myJobs.length && <Empty>No stops assigned today</Empty>}
                    <div className="return-depot">
                      <Warehouse size={18} />
                      <div>
                        <strong>Return to Calgary SE Depot</strong>
                        <p>
                          {myJobs.length
                            ? `${legMetrics(
                                { ...myJobs[myJobs.length - 1]!, ...DEPOT },
                                myJobs[myJobs.length - 1]!,
                              ).km.toFixed(1)} km return leg`
                            : "Your route begins here"}
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>
              <nav className="phone-nav">
                {[
                  { id: "load", label: "Morning Load", icon: Package },
                  { id: "route", label: "My Route Today", icon: RouteIcon },
                  { id: "details", label: "Job Details", icon: ClipboardList },
                ].map((tabItem) => (
                  <button
                    key={tabItem.id}
                    className={
                      search.mobileTab === tabItem.id ||
                      (search.mobileTab !== "load" &&
                        search.mobileTab !== "details" &&
                        tabItem.id === "route")
                        ? "active"
                        : ""
                    }
                    onClick={() => updateSearch({ mobileTab: tabItem.id })}
                  >
                    <tabItem.icon size={20} />
                    <span>{tabItem.label}</span>
                  </button>
                ))}
              </nav>
            </div>
          </>
        ) : (
          <>
            <div className="page-heading">
              <div>
                <div className="breadcrumb">
                  Workspace <ChevronRight size={12} />{" "}
                  {tabs.find((tabItem) => tabItem.id === tab)?.label}
                </div>
                <h1>
                  {tab === "dispatch"
                    ? "Dispatch board"
                    : tab === "routes"
                    ? "Coordinate routes"
                    : tab === "loads"
                    ? "Morning truck loads"
                    : "Crew & fleet"}
                </h1>
                <p>
                  {tab === "dispatch"
                    ? "A clear plan for every truck. A better day for every installer."
                    : tab === "routes"
                    ? "See the day’s stops, straight-line routes and estimated travel."
                    : tab === "loads"
                    ? "Stage cabinet packages in reverse route order. Load once, unload easily."
                    : "Manage your team’s daily availability and truck capacity."}
                </p>
              </div>
              <div className="heading-actions">
                <button className="outline-button" onClick={() => setNewOpen(true)}>
                  <Plus size={16} /> New Job
                </button>
                <button
                  className="primary-button"
                  disabled={!unassigned.length}
                  onClick={auto}
                >
                  <Sparkles size={16} /> Auto-Spread & Optimize
                </button>
              </div>
            </div>
            <div className="day-toolbar">
              <div className="date-group">
                <button
                  className="icon-button"
                  aria-label="Previous day"
                  onClick={() => changeDate(-1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <div className="date-picker">
                  <CalendarDays size={16} />
                  <span>{niceDate}</span>
                  <input
                    aria-label="Schedule date"
                    type="date"
                    value={date}
                    onChange={(event) => updateSearch({ date: event.target.value })}
                  />
                </div>
                <button
                  className="icon-button"
                  aria-label="Next day"
                  onClick={() => changeDate(1)}
                >
                  <ChevronRight size={16} />
                </button>
                <button className="today-button" onClick={() => updateSearch({ date: DEMO_DATE })}>
                  Demo day
                </button>
              </div>
              <span className="toolbar-note">
                <span className="live-dot" /> {active} installers available{" "}
                <span className="dot-divider">·</span> 8:00 AM – 4:00 PM
              </span>
            </div>
            <div className="metrics-grid">
              <Metric
                label="TOTAL JOBS"
                value={dayJobs.length}
                icon={<ClipboardList size={19} />}
                detail={
                  <>
                    <strong>{assigned.length} scheduled</strong>
                    <span>across Greater Calgary</span>
                  </>
                }
              />
              <Metric
                label="NEEDS ASSIGNMENT"
                value={unassigned.length}
                icon={<AlertCircle size={19} />}
                detail={
                  <>
                    <strong className="warning-text">
                      {unassigned.length ? "Ready to dispatch" : "Queue cleared"}
                    </strong>
                    <span>installations, deliveries & service</span>
                  </>
                }
              />
              <Metric
                label="CREW UTILIZATION"
                value={`${capacity ? Math.round((totalHours / capacity) * 100) : 0}%`}
                icon={<Users size={19} />}
                detail={
                  <>
                    <strong>
                      {totalHours} / {capacity} hours
                    </strong>
                    <div className="mini-progress">
                      <i
                        style={{
                          width: `${Math.min(
                            100,
                            capacity ? (totalHours / capacity) * 100 : 0,
                          )}%`,
                        }}
                      />
                    </div>
                  </>
                }
              />
              <Metric
                label="ESTIMATED TRAVEL"
                value={`${distance.toFixed(0)}`}
                unit="km"
                icon={<RouteIcon size={19} />}
                detail={
                  <>
                    <strong>
                      {formatMinutes(
                        trucks.reduce(
                          (sum, truck) => sum + routeMetrics(orderedJobs(jobs, truck.id, date)).minutes,
                          0,
                        ),
                      )}{" "}
                      total drive time
                    </strong>
                    <span>round trips · coordinate estimates</span>
                  </>
                }
              />
            </div>
            {tab === "dispatch" ? (
              <div className="dispatch-layout">
                <section className="queue panel">
                  <div className="queue-heading">
                    <div>
                      <h3>
                        Unassigned queue{" "}
                        <span className="count-bubble">{unassigned.length}</span>
                      </h3>
                      <p>Ready for a truck and a time slot</p>
                    </div>
                    <button
                      className="icon-button"
                      aria-label="Add queued job"
                      onClick={() => setNewOpen(true)}
                    >
                      <Plus size={17} />
                    </button>
                  </div>
                  <div className="queue-search">
                    <Search size={15} />
                    <input
                      aria-label="Search unassigned jobs"
                      placeholder="Search client, city or job…"
                      value={search.q}
                      onChange={(event) => updateSearch({ q: event.target.value })}
                    />
                  </div>
                  <div className="queue-list">
                    {unassigned
                      .filter((job) =>
                        `${job.clientName} ${job.city} ${job.id}`
                          .toLowerCase()
                          .includes(search.q.toLowerCase()),
                      )
                      .map((job) => (
                        <article className="queue-card" key={job.id}>
                          <div className="card-meta">
                            <TypeBadge type={job.type} />
                            <span className="job-id">#{job.id.slice(4)}</span>
                          </div>
                          <button
                            className="job-name-link"
                            onClick={() => setSelected(job.id)}
                          >
                            {job.clientName}
                          </button>
                          <p className="job-address">{job.address}</p>
                          <span className="city-badge">
                            <MapPin size={11} />
                            {job.city}
                          </span>
                          <div className="queue-card-footer">
                            <div className="job-estimates">
                              <span>
                                <Clock3 size={12} />
                                {job.estimatedManHours}h
                              </span>
                              <span>
                                <Package size={12} />
                                {job.loadUnits} units
                              </span>
                            </div>
                            <Pick
                              value=""
                              onChange={(id) => assign(job, id)}
                              label={`Assign ${job.clientName}`}
                              placeholder="Assign truck"
                              options={truckOptions.filter((truck) => truck.value !== "none")}
                            />
                          </div>
                        </article>
                      ))}
                    {!unassigned.length && <Empty>All jobs assigned</Empty>}
                    {unassigned.length > 0 &&
                      !unassigned.some((job) =>
                        `${job.clientName} ${job.city} ${job.id}`
                          .toLowerCase()
                          .includes(search.q.toLowerCase()),
                      ) && (
                        <div className="empty">
                          <Search size={24} />
                          <strong>No matching jobs</strong>
                          <button className="outline-button" onClick={() => updateSearch({ q: "" })}>
                            Clear search
                          </button>
                        </div>
                      )}
                  </div>
                  <div className="queue-bottom">
                    <span className="live-dot" />{" "}
                    {unassigned.reduce((sum, job) => sum + job.estimatedManHours, 0)} hours waiting for assignment
                  </div>
                </section>
                <section className="schedule panel">
                  <div className="panel-title">
                    <div>
                      <h3>
                        Truck schedule{" "}
                        <span className="count-bubble">10 trucks</span>
                      </h3>
                      <p>Jobs are shown in route order</p>
                    </div>
                    <div className="type-legend">
                      <span>
                        <i className="install-dot" />
                        Install
                      </span>
                      <span>
                        <i className="delivery-dot" />
                        Delivery
                      </span>
                      <span>
                        <i className="service-dot" />
                        Service
                      </span>
                    </div>
                  </div>
                  <div className="schedule-column-head">
                    <span>INSTALLER / TRUCK</span>
                    <span>ROUTE & ASSIGNED JOBS <ArrowRight size={12} /></span>
                    <span>DAY TOTAL</span>
                  </div>
                  <div className="truck-rows">
                    {trucks.map((truck) => {
                      const route = orderedJobs(jobs, truck.id, date);
                      const hours = route.reduce((sum, job) => sum + job.estimatedManHours, 0);
                      const metrics = routeMetrics(route);
                      return (
                        <div className="truck-row" key={truck.id}>
                          <div className="truck-person">
                            <div className={`crew-avatar avatar-${truck.truckNumber % 4}`}>
                              {initials(truck.name)}
                            </div>
                            <div>
                              <strong>{truck.name}</strong>
                              <span>
                                <TruckIcon size={11} /> Truck {String(truck.truckNumber).padStart(2, "0")}{" "}
                                <i className="live-dot" />
                              </span>
                            </div>
                          </div>
                          <div className="route-cards">
                            {route.length ? (
                              route.map((job, index) => (
                                <button
                                  className={`schedule-job ${job.type.toLowerCase()}`}
                                  key={job.id}
                                  onClick={() => setSelected(job.id)}
                                >
                                  <div>
                                    <span className="sequence-pill">{index + 1}</span>
                                    <span className="schedule-type">
                                      {job.type === "Installation" ? "INSTALL" : job.type.toUpperCase()}
                                    </span>
                                    <span className="schedule-hours">{job.estimatedManHours}h</span>
                                  </div>
                                  <strong>{job.clientName}</strong>
                                  <span>
                                    {job.city} <span className="dot-divider">·</span> {job.loadUnits} units
                                  </span>
                                  {job.status === "Completed" && <span className="completed-label">✓ Completed</span>}
                                </button>
                              ))
                            ) : (
                              <div className="open-route">
                                <span />
                                <p>
                                  {truck.status === "Off duty" || truck.dailyCapacityHours === 0
                                    ? "Installer off duty"
                                    : "No jobs assigned"}
                                </p>
                                <span />
                              </div>
                            )}
                          </div>
                          <div className="truck-total">
                            <strong className={hours > truck.dailyCapacityHours ? "warning-text" : ""}>
                              {hours.toFixed(1)} <span>/ {truck.dailyCapacityHours}h</span>
                            </strong>
                            <div className={`capacity-bar ${hours > truck.dailyCapacityHours ? "over" : ""}`}>
                              <i
                                style={{
                                  width: `${Math.min(
                                    100,
                                    truck.dailyCapacityHours ? (hours / truck.dailyCapacityHours) * 100 : 0,
                                  )}%`,
                                }}
                              />
                            </div>
                            <span>
                              {metrics.km.toFixed(0)} km <span className="dot-divider">·</span> {formatMinutes(metrics.minutes)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="schedule-bottom">
                    <span>
                      <Warehouse size={13} /> Routes include return to Calgary SE Depot
                    </span>
                    <span>
                      <Clock3 size={13} /> 50 km/h average · 1.3× road factor
                    </span>
                  </div>
                </section>
              </div>
            ) : tab === "routes" ? (
              <RoutePlot jobs={jobs} trucks={trucks} date={date} onJob={(job) => setSelected(job.id)} />
            ) : tab === "loads" ? (
              <div className="loads-grid">
                {trucks.map((truck) => {
                  const route = orderedJobs(jobs, truck.id, date);
                  const units = route.reduce((sum, job) => sum + job.loadUnits, 0);
                  const loaded = route.length > 0 && route.every((job) => job.status !== "Scheduled");
                  return (
                    <section className="panel load-panel" key={truck.id}>
                      <div className="panel-title">
                        <div>
                          <h3>
                            <TruckIcon size={17} /> Truck {String(truck.truckNumber).padStart(2, "0")}
                          </h3>
                          <p>{truck.name}</p>
                        </div>
                        <span className={`badge ${loaded ? "completed" : "neutral"}`}>
                          {loaded ? "Loaded" : "Staging"}
                        </span>
                      </div>
                      <div className="load-capacity">
                        <strong>
                          {units} <span>/ {truck.maxLoadUnits} units</span>
                        </strong>
                        <div className="capacity-bar">
                          <i
                            style={{
                              width: `${Math.min(100, (units / truck.maxLoadUnits) * 100)}%`,
                            }}
                          />
                        </div>
                        <p>Load last stop first (LIFO)</p>
                      </div>
                      {[...route]
                        .reverse()
                        .map((job, index) => (
                          <button className="load-list-item" key={job.id} onClick={() => setSelected(job.id)}>
                            <span className="stop-index">{index + 1}</span>
                            <div>
                              <strong>{job.clientName}</strong>
                              <p>Route stop {job.sequenceOrder} · {job.city}</p>
                            </div>
                            <span>{job.loadUnits} units</span>
                          </button>
                        ))}
                      {!route.length && <Empty>No packages assigned</Empty>}
                      <button
                        className={loaded ? "outline-button full-width" : "primary-button full-width"}
                        disabled={!route.length}
                        onClick={() => loadTruck(truck, !loaded)}
                      >
                        <CheckCheck size={16} />
                        {loaded ? "Clear Load Confirmation" : "Mark Truck Loaded"}
                      </button>
                    </section>
                  );
                })}
              </div>
            ) : (
              <section className="panel fleet-panel">
                <div className="panel-title">
                  <div>
                    <h3>Installers & trucks</h3>
                    <p>
                      Set availability for {niceDate}. Existing jobs are kept when capacity changes; review any overages.
                    </p>
                  </div>
                  <span className="badge neutral">{active} available</span>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>INSTALLER</th>
                        <th>TRUCK</th>
                        <th>AVAILABILITY</th>
                        <th>DAILY HOURS</th>
                        <th>LOAD CAPACITY</th>
                        <th>ASSIGNED TODAY</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trucks.map((truck) => (
                        <tr key={truck.id}>
                          <td>
                            <div className="fleet-person">
                              <div className="crew-avatar">{initials(truck.name)}</div>
                              <strong>{truck.name}</strong>
                            </div>
                          </td>
                          <td>Truck {String(truck.truckNumber).padStart(2, "0")}</td>
                          <td>
                            <Pick
                              value={truck.status}
                              onChange={(value) =>
                                setTrucks((previous) =>
                                  previous.map((item) =>
                                    item.id === truck.id
                                      ? { ...item, status: value === "Off duty" ? "Off duty" : "Available" }
                                      : item,
                                  ),
                                )
                              }
                              label={`Availability for ${truck.name}`}
                              options={[
                                { value: "Available", label: "Available" },
                                { value: "Off duty", label: "Off duty" },
                              ]}
                            />
                          </td>
                          <td>
                            <input
                              className="hours-input"
                              type="number"
                              min="0"
                              max="16"
                              step="0.5"
                              aria-label={`Daily hours for ${truck.name}`}
                              value={truck.dailyCapacityHours}
                              onChange={(event) =>
                                setTrucks((previous) =>
                                  previous.map((item) =>
                                    item.id === truck.id
                                      ? { ...item, dailyCapacityHours: Math.max(0, Math.min(16, Number(event.target.value))) }
                                      : item,
                                  ),
                                )
                              }
                            />
                            <span className="muted"> h</span>
                          </td>
                          <td>{truck.maxLoadUnits} units</td>
                          <td>
                            {orderedJobs(jobs, truck.id, date).reduce((sum, job) => sum + job.estimatedManHours, 0)}h ·{" "}
                            {orderedJobs(jobs, truck.id, date).length} stops
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            <footer className="page-footer">
              <span>
                <span className="local-dot" /> Mock data workspace · no changes are saved after refresh
              </span>
              <span>Built for the work ahead.</span>
            </footer>
          </>
        )}
      </main>
      {notice && (
        <div className="notice" role="status">
          <CircleCheck size={18} />
          <span>{notice}</span>
          <button aria-label="Dismiss notification" onClick={() => setNotice("")}>
            <X size={16} />
          </button>
        </div>
      )}
      <Dialog
        open={!!currentJob}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="job-dialog">
          <DialogTitle>{currentJob?.clientName}</DialogTitle>
          <DialogDescription>
            {currentJob?.id} · Site information and dispatch assignment
          </DialogDescription>
          {currentJob && (
            <>
              <div className="card-meta">
                <TypeBadge type={currentJob.type} />
                <span className="badge neutral">{currentJob.status}</span>
              </div>
              <div className="detail-address">
                <MapPin size={20} />
                <div>
                  <strong>{currentJob.address}</strong>
                  <p>
                    {currentJob.city} · {currentJob.lat.toFixed(4)}, {currentJob.lng.toFixed(4)}
                  </p>
                </div>
              </div>
              <div className="detail-stats">
                <span>
                  <Clock3 size={17} />
                  {currentJob.estimatedManHours} hours on site
                </span>
                <span>
                  <Package size={17} />
                  {currentJob.loadUnits} cabinet units
                </span>
              </div>
              <label className="field-label">
                Assigned truck
                <Pick
                  value={currentJob.assignedTruckId ?? "none"}
                  onChange={(value) => assign(currentJob, value)}
                  label="Assigned truck"
                  options={truckOptions}
                />
              </label>
              <div>
                <h4>Site notes</h4>
                <p className="site-notes">{currentJob.notes}</p>
              </div>
              <FieldNote
                key={currentJob.id}
                onSave={(note) => {
                  setJobs((previous) =>
                    previous.map((job) =>
                      job.id === currentJob.id ? { ...job, notes: `${job.notes}\nField note: ${note}` } : job,
                    ),
                  );
                  notify("Field note added. Both views are up to date.");
                }}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
      <NewJobModal
        open={newOpen}
        onOpenChange={setNewOpen}
        date={date}
        onCreate={(job) => {
          setJobs((previous) => [...previous, job]);
          setNewOpen(false);
          notify("New job added to the unassigned queue.");
        }}
      />
      {hydrated && <span data-testid="app-ready" hidden />}
    </div>
  );
}

function Metric({
  label,
  value,
  unit,
  icon,
  detail,
}: {
  label: string;
  value: string | number;
  unit?: string;
  icon: ReactNode;
  detail: ReactNode;
}) {
  return (
    <section className="metric panel">
      <div className="metric-top">
        <span>{label}</span>
        <div>{icon}</div>
      </div>
      <div className="metric-value">
        {value}
        <span>{unit}</span>
      </div>
      <div className="metric-detail">{detail}</div>
    </section>
  );
}

function FieldNote({ onSave }: { onSave: (note: string) => void }) {
  const [note, setNote] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (note.trim()) {
          onSave(note.trim());
          setNote("");
        }
      }}
    >
      <label className="field-label">
        Add a field note
        <textarea
          aria-label="Field note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Site update, missing part, access instructions…"
          rows={3}
        />
      </label>
      <button type="submit" className="primary-button" disabled={!note.trim()}>
        <Plus size={15} /> Save Field Note
      </button>
    </form>
  );
}

function NewJobModal({
  open,
  onOpenChange,
  date,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  date: string;
  onCreate: (job: Job) => void;
}) {
  const [city, setCity] = useState("Calgary SE");
  const [type, setType] = useState<JobType>("Installation");
  const [lat, setLat] = useState("50.971");
  const [lng, setLng] = useState("-113.968");
  const [error, setError] = useState("");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>New job</DialogTitle>
        <DialogDescription>Add an installation, delivery or service job to the queue.</DialogDescription>
        <form
          className="new-job-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const latitude = Number(lat),
              longitude = Number(lng);
            if (
              !lat.trim() ||
              !lng.trim() ||
              !Number.isFinite(latitude) ||
              !Number.isFinite(longitude) ||
              Math.abs(latitude) > 90 ||
              Math.abs(longitude) > 180
            ) {
              setError("Enter valid latitude and longitude coordinates.");
              return;
            }
            onCreate({
              id: `JOB-${Date.now()}`,
              clientName: String(form.get("client")),
              address: String(form.get("address")),
              city,
              lat: latitude,
              lng: longitude,
              type,
              estimatedManHours: Number(form.get("hours")),
              loadUnits: Number(form.get("units")),
              scheduledDate: String(form.get("date")),
              assignedTruckId: null,
              sequenceOrder: 0,
              status: "Unassigned",
              notes: String(form.get("notes")),
            });
            setError("");
          }}
        >
          <label className="field-label">
            Client / project name
            <input required name="client" placeholder="e.g. The Adams Family" />
          </label>
          <label className="field-label">
            Site address
            <input required name="address" placeholder="Street address" />
          </label>
          <div className="form-row">
            <label className="field-label">
              City preset
              <Pick
                value={city}
                onChange={(value) => {
                  setCity(value);
                  const preset = cityPresets.find((item) => item.city === value);
                  if (preset) {
                    setLat(String(preset.lat));
                    setLng(String(preset.lng));
                  }
                }}
                label="City preset"
                options={cityPresets.map((preset) => ({ value: preset.city, label: preset.city }))}
              />
            </label>
            <label className="field-label">
              Job type
              <Pick
                value={type}
                onChange={(value) => setType(value as JobType)}
                label="Job type"
                options={["Installation", "Delivery", "Service"].map((value) => ({ value, label: value }))}
              />
            </label>
          </div>
          <div className="form-row">
            <label className="field-label">
              Latitude
              <input
                required
                type="number"
                step="any"
                min="-90"
                max="90"
                value={lat}
                onChange={(event) => setLat(event.target.value)}
              />
            </label>
            <label className="field-label">
              Longitude
              <input
                required
                type="number"
                step="any"
                min="-180"
                max="180"
                value={lng}
                onChange={(event) => setLng(event.target.value)}
              />
            </label>
          </div>
          <p className="form-hint">
            Preset coordinates are approximate. Enter exact site coordinates if known.
          </p>
          <div className="form-row">
            <label className="field-label">
              Estimated man-hours
              <input
                required
                name="hours"
                type="number"
                min="0.5"
                max="16"
                step="0.5"
                defaultValue="3"
              />
            </label>
            <label className="field-label">
              Cabinet load units
              <input
                required
                name="units"
                type="number"
                min="0"
                step="1"
                defaultValue="8"
              />
            </label>
          </div>
          <label className="field-label">
            Scheduled date
            <input required type="date" name="date" defaultValue={date} />
          </label>
          <label className="field-label">
            Site notes
            <textarea name="notes" rows={2} placeholder="Access details, special instructions…" />
          </label>
          {error && <p className="warning-text" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" className="outline-button" onClick={() => onOpenChange(false)}>
              Cancel
            </button>
            <button type="submit" className="primary-button">
              <Plus size={16} /> Create Job
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
