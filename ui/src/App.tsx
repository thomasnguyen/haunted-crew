import { useAppApi, useAppInfo } from '@kirocrew/app-sdk'
import { Badge, Btn, Card, CardTitle, EmptyState, ErrorNotice, Modal, PageHeader, Skeleton, StatCard } from '@kirocrew/app-sdk/ui'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

const BASE = '/api/apps/haunted-crew'
const REFRESH_MS = 30_000

type Acceptance = { line: string; verdict: 'PASS' | 'FAIL' | null }
type Lane = {
  name: string
  title: string
  status: string
  ahead: number
  verdict: 'PASS' | 'FAIL' | null
  acceptance: Acceptance[]
  compares: string[]
  pr: string | null
  updated?: number
}
type Project = { path: string; name: string; lanes?: Lane[]; error?: string }
type Opened = { url: string; title: string }

const pictureUrl = (project: string, file: string) =>
  `${BASE}/picture?project=${encodeURIComponent(project)}&file=${encodeURIComponent(file)}`

// compare-<page>.png -> <page>
const pageName = (file: string) => (file.split('/').pop() ?? file).replace(/^compare-/, '').replace(/\.png$/, '')

const isWebUrl = (url: string) => /^https?:\/\//i.test(url)

// PASS is green, FAIL is red, every other state stays neutral so only a verdict draws the eye.
const statusVariant = (status: string) => (status === 'passed' ? 'ok' : status === 'failed' ? 'err' : 'muted')
const verdictVariant = (verdict: string | null) => (verdict === 'PASS' ? 'ok' : verdict === 'FAIL' ? 'err' : 'muted')

const allLanes = (projects: Project[]) => projects.flatMap((p) => p.lanes ?? [])

// The host may hand back a new client object on every render. Reading it through a ref keeps the effects below from
// running again each time they set state.
function useStableApi() {
  const api = useAppApi()
  const ref = useRef(api)
  ref.current = api
  return ref
}

// Side-by-side layout needs the card's own width, not the window's: the host sidebar changes how much room a card gets.
const WIDE_CARD_PX = 1000

function useWide(): [RefObject<HTMLDivElement>, boolean] {
  const ref = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width > WIDE_CARD_PX))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, wide]
}

function Picture({ project, file, label, onOpen }: { project: string; file: string; label: string; onOpen: (o: Opened) => void }) {
  const api = useStableApi()
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let made: string | null = null
    let cancelled = false
    setFailed(false)
    api.current
      .raw(pictureUrl(project, file))
      .then((res: Response) => res.blob())
      .then((blob: Blob) => {
        if (cancelled) return
        made = URL.createObjectURL(blob)
        setUrl(made)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [api, project, file])

  if (failed) return <div className="text-xs text-muted">Picture for {label} could not be loaded.</div>
  if (!url) return <Skeleton rows={3} />
  return (
    <button
      type="button"
      className="block w-full text-left bg-transparent border border-border rounded-md p-1 cursor-pointer"
      onClick={() => onOpen({ url, title: label })}
      aria-label={`Open the ${label} comparison full size`}
    >
      <img
        src={url}
        alt={`Before and after, ${label}`}
        className="block mx-auto rounded-sm"
        style={{ maxWidth: '100%', maxHeight: 360, objectFit: 'contain' }}
      />
    </button>
  )
}

function LaneCard({ project, lane, onOpen }: { project: string; lane: Lane; onOpen: (o: Opened) => void }) {
  const [bodyRef, wide] = useWide()
  const hasBoth = lane.acceptance.length > 0 && lane.compares.length > 0
  return (
    <Card className="mb-3.5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <CardTitle>{lane.name}</CardTitle>
          <div className="text-sm text-muted">{lane.title}</div>
        </div>
        <Badge variant={statusVariant(lane.status)}>{lane.status}</Badge>
      </div>

      <div
        ref={bodyRef}
        className="mt-3"
        style={wide && hasBoth ? { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr)', gap: 24, alignItems: 'start' } : undefined}
      >
        {lane.acceptance.length > 0 && (
          <ul className="list-none p-0 m-0 flex flex-col gap-1.5">
            {lane.acceptance.map((a) => (
              <li key={a.line} className="flex items-start gap-2 text-sm">
                <Badge variant={verdictVariant(a.verdict)}>{a.verdict ?? 'not yet'}</Badge>
                <span className="min-w-0">{a.line}</span>
              </li>
            ))}
          </ul>
        )}

        {lane.compares.length > 0 && (
          <div
            className={wide && hasBoth ? '' : lane.acceptance.length > 0 ? 'mt-3' : ''}
            style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}
          >
            {lane.compares.map((file) => (
              <div key={`${file}:${lane.updated ?? 0}`} className="min-w-0">
                <Picture project={project} file={file} label={`${lane.name}, ${pageName(file)}`} onOpen={onOpen} />
                <div className="text-xs text-muted mt-1 text-center">{pageName(file)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {lane.pr && (
        <div className="mt-3 text-sm">
          Pull request:{' '}
          {isWebUrl(lane.pr) ? (
            <a href={lane.pr} target="_blank" rel="noopener noreferrer" className="text-accent underline">
              {lane.pr}
            </a>
          ) : (
            lane.pr
          )}
        </div>
      )}
    </Card>
  )
}

function FirstRun() {
  return (
    <EmptyState
      icon="👻"
      title="No project is set up yet"
      subtitle="Try the crew on the sample bakery site. Replace <app> with the folder this app was installed from."
      action={
        <pre className="text-left text-xs bg-card border border-border rounded-md px-3 py-2 m-0 overflow-x-auto">
          {'node <app>/bin/haunt.mjs demo /tmp/hollow-lane\ncd /tmp/hollow-lane\nnode .crew/bin/line.mjs evening-hours'}
        </pre>
      }
    />
  )
}

export default function HauntedCrew() {
  const api = useStableApi()
  const info = useAppInfo()
  const active = info?.active !== false

  const [projects, setProjects] = useState<Project[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [opened, setOpened] = useState<Opened | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    try {
      const data = await api.current.get(`${BASE}/projects`)
      setProjects(Array.isArray(data?.projects) ? data.projects : [])
      setError(null)
    } catch (e: any) {
      setError(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }, [api])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!active) return
    const id = setInterval(load, REFRESH_MS)
    return () => clearInterval(id)
  }, [active, load])

  const lanes = projects ? allLanes(projects) : []
  const count = (...statuses: string[]) => lanes.filter((l) => statuses.includes(l.status)).length

  return (
    <>
      <PageHeader
        title="The Haunted Crew"
        subtitle="Every change goes down the line: brief, build in its own worktree, picture review, pull request. Nothing merges itself."
        actions={
          <Btn onClick={load} disabled={busy}>
            {busy ? 'Refreshing…' : 'Refresh'}
          </Btn>
        }
      />
      <div className="px-6 pb-8 overflow-y-auto flex-1 min-h-0">
        <div className="grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(150px,1fr))] mb-6">
          <StatCard label="Lanes in review" value={projects ? count('built') : '–'} />
          <StatCard label="Passed" value={projects ? count('passed', 'pr-preview') : '–'} accent />
          <StatCard label="Failed" value={projects ? count('failed') : '–'} />
          <StatCard label="PRs open" value={projects ? count('pr') : '–'} />
        </div>

        {error && <ErrorNotice message={error} />}
        {!projects && !error && <Skeleton rows={4} />}
        {projects && projects.length === 0 && <FirstRun />}

        {projects?.map((project) => (
          <section key={project.path} className="mb-6">
            <div className="flex items-baseline gap-2 mb-2">
              <h2 className="text-base font-semibold m-0">{project.name}</h2>
              <span className="text-xs text-muted truncate">{project.path}</span>
            </div>
            {project.error && <ErrorNotice message={project.error} />}
            {!project.error && (project.lanes ?? []).length === 0 && (
              <div className="text-sm text-muted">No briefs and no lanes yet.</div>
            )}
            {[...(project.lanes ?? [])]
              .sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0))
              .map((lane) => (
                <LaneCard key={lane.name} project={project.path} lane={lane} onOpen={setOpened} />
              ))}
          </section>
        ))}
      </div>

      <Modal open={opened !== null} onClose={() => setOpened(null)} title={opened?.title ?? ''} maxWidth={1400}>
        {opened && <img src={opened.url} alt={opened.title} className="block max-w-full h-auto mx-auto" />}
      </Modal>
    </>
  )
}
