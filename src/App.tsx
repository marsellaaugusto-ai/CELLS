import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useFormulaAssist } from './components/FormulaAssist';
import { ask, Notices, notify, setNoticeUndo } from './components/Notices';
import { inRect, parseKey, rectKeys, rectOf, rectLabel, toKey, type Rect } from './model/address';
import { download, toCsv } from './model/csv';
import { isOwnClip, makeClip, pasteBlock, type Clip } from './state/clipboard';
import { fillCells, type FillMode } from './state/fill';
import { coveredCells } from './model/moveBlock';
import { sampleWorkbook } from './model/sample';
import type { Sheet, Workbook, WorkbookSummary } from './model/types';
import { isError, newId, newWorkbook } from './model/types';
import { evaluateWorkbook, type Computed, type Evaluation } from './engine/evaluate';
import { spillRect, spillTargets } from './engine/spill';
import { matrixMarks } from './model/matrixMarks';
import { IterationStatus } from './components/IterationStatus';
import { GuidePanel } from './components/GuidePanel';
import { usedRect, type Edit } from './state/workbook';
import type { ImportReport } from './io/xlsx';
import { parseCsv } from './model/csv';
import { Book, fromBase64 } from './collab/book';
import { makeMe, type Peer } from './collab/presence';
import { connect } from './collab/provider';
import { cloudTransport, roomTransport, tabTransport, type Room, type Users } from './collab/transport';
import { localStore } from './storage/local';
import { addMember, cloudStore, listMembers, removeMember, supabase } from './storage/cloud';
import type { Store, StoredBook } from './storage/store';
import { pageCapability, sharedDb, sharedStore, type Db } from './storage/shared';
import { afterRelease } from './components/afterRelease';
import { SheetCanvases, saveCanvas, type CanvasEnv } from './components/canvas/CanvasArea';
import { SheetDock } from './components/dock/SheetDock';
import { dragSeparator } from './components/dragSeparator';
import { DisplayControls } from './components/displays/DisplayControls';
import { PopoutWindow } from './components/displays/PopoutWindow';
import { popoutKeys } from './components/displays/hostDoc';
import { installTips } from './components/hoverTips';
import { StripMore, useNarrow } from './components/displays/StripMore';
import { DISPLAYS, SIDE_W, useDisplays, type DisplayId } from './components/displays/displayState';
import { CHART_EDIT_CARD, isDockTab, type DockState, type DockTab } from './components/dock/dockState';
import { useDockAutoOpen } from './components/dock/useDockAutoOpen';
import { placeOf, type CanvasSpec } from './canvas/types';
import { starterCanvas } from './canvas/starter';
import { CommandPalette } from './components/CommandPalette';
import { Welcome, type WelcomeChoice } from './components/Welcome';
import { buildCommands } from './components/appCommands';
import { DEFAULT_LINES, type LineOptions } from './equations/lines';
import { diagramCanvas, exportGlossary, exportPicture, exportSvg, fitZoom } from './equations/exportDiagrams';
import { SheetImages } from './components/images/SheetImages';
import { PlaceImage, ToSheetButton } from './components/images/placeContext';
import { useImagePlacer } from './components/images/useImagePlacer';
import { ZoomControl, clampZoom } from './components/Zoom';
import { EQ_ZOOM } from './components/eqZoom';
import { NotationSwitch } from './components/NotationSwitch';
import { LevelBar } from './components/LevelBar';
import type { Level as EqLevel } from './equations/levels';
// The equation map loads when it is first shown: it doesn't weigh on opening the app.
const PrintDialog = lazy(() => import('./components/print/PrintDialog').then((m) => ({ default: m.PrintDialog })));
const ProgramEditor = lazy(() => import('./components/programs/ProgramEditor').then((m) => ({ default: m.ProgramEditor })));
const EquationView = lazy(() => import('./components/EquationView').then((m) => ({ default: m.EquationView })));
const MotorView = lazy(() => import('./components/MotorView').then((m) => ({ default: m.MotorView })));
const LevelView = lazy(() => import('./components/LevelView').then((m) => ({ default: m.LevelView })));
import { auditWorkbook, sortFindings, type Finding } from './equations/audit';
import { auditData } from './review/auditData';
import { pivotLook } from './pivot/look';
import { Toolbar } from './components/Toolbar';
import { FindBar } from './components/FindBar';
import { useClipMark, useGridFrames } from './components/useGridFrames';
import { InsertFunction } from './components/InsertFunction';
import { ContextStrip } from './components/review/ContextStrip';
import { contextAt } from './review/context';
import { useEditTools } from './components/useEditTools';
import { CellSizeDialog } from './components/CellSizeDialog';
import { starterView } from './view3d/types';
import { DEFAULT_COL_W, Grid, SHEET_ZOOM, type GridActions, type Selection } from './components/Grid';
import type { Pointed } from './components/CellEditor';
import { NotationBar, type Highlight } from './components/NotationBar';
import { CellMathTip } from './components/CellMathTip';
import type { Level, VarStyle } from './notation/notation';
import {
  ArchivoPanel,
  DatosPanel,
  FormatoPanel,
  FormulasPanel,
  GraficosPanel,
  EcuacionPanel,
  VistaPanel,
  type PanelProps,
  type ShowOptions,
} from './components/Panels';
import { ensureFont } from './model/fonts';
import { MODES, ModeHead, People, Rail, type ModeId, type Theme } from './components/ui';
import { autoScale, css, setUiScale, type UiScalePref } from './uiScale';
import { AppHeader, VersionBadge } from './components/AppHeader';
import { FoldScope, openSection } from './components/fold';
import { CeldaPanel } from './components/CellPanel';
import { useAutoVersions } from './components/History';
import { blockedBy, groupAt, type CellGroup } from './model/groups';
import { lockedText, makeGroup, ungroup } from './components/groupOps';
import { ContextMenu } from './components/ContextMenu';
import { checkExercise, studentBlocks } from './model/exercise';
import { activeOf, blocksOf, stepInBlock } from './components/selection';
import { hasUnits, inferUnits } from './units/infer';
import { semaphore } from './review/semaphore';
import { CellMenu, structureEdit, type MenuOn } from './components/CellMenu';
import { useSliders, withOverrides } from './components/useSliders';
import { sliderFor } from './components/SlidersCard';
import { cellSlider, withSliderValue } from './model/sliderFormula';
import { ExplorePanel } from './components/ExplorePanel';
import { SharePanel } from './components/SharePanel';
import { useQuotes } from './quotes/useQuotes';
import { NameBox } from './components/NameBox';
import { useLinks } from './links/useLinks';
import { announceSaved } from './links/saved';
import { snapshotOf } from './links/fetchLinks';
import { outsideCells } from './quotes/describe';
import { readPref, writePref } from './storage/prefs';
import { ProgramsPanel } from './components/programs/ProgramsPanel';
import type { ToSheet } from './components/programs/TrajectoryPanel';
import { setExactDisplay, setExactToggle, shownNumber } from './engine/exact';
import { PROGRAM_TEMPLATES, programFrom } from './programs/templates';

type SaveState = 'saved' | 'saving' | 'error';
export type CollabState = 'tabs' | 'cloud' | 'shared' | 'offline';

const PANELS = {
  guia: GuidePanel,
  celda: CeldaPanel,
  archivo: ArchivoPanel,
  datos: DatosPanel,
  formato: FormatoPanel,
  formulas: FormulasPanel,
  graficos: GraficosPanel,
  ecuacion: EcuacionPanel,
  programas: ProgramsPanel,
  explorar: ExplorePanel,
  compartir: SharePanel,
  vista: VistaPanel,
};

type ThemePref = 'dark' | 'light' | 'system';

const statFmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

const PANEL_W = { min: 220, normal: 272, max: 640 };

/** Larger selections draw only the active cell's diagram (scanning them would be slow). */
const MAX_EQ_RANGE = 5000;

/** How many recalculations a loop may go on by itself after a change before waiting for a click. */
const MAX_AUTO_ROUNDS = 40;

const DEFAULT_SHOW: ShowOptions = { colHeads: true, rowHeads: true, formulas: false, compact: false, spacing: 'thin', cellFont: 'IBM Plex Sans', toolbar: true, matrices: true, outline: 'combinada' };

/** The theme to show: the chosen one, or the system's when set to automatic. */
function useResolvedTheme(pref: ThemePref): Theme {
  const query = '(prefers-color-scheme: light)';
  const [systemLight, setSystemLight] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const onChange = () => setSystemLight(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const theme: Theme = pref === 'system' ? (systemLight ? 'light' : 'dark') : pref;
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return theme;
}

const bookFrom = (stored: StoredBook) => (stored.state ? new Book(fromBase64(stored.state)) : Book.fromWorkbook(stored.wb));

export default function App() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  // What came back from the email link when it didn't sign in (expired, already used…).
  const [authNotice, setAuthNotice] = useState<string | null>(() => {
    const params = new URLSearchParams(location.hash.slice(1) || location.search);
    const code = params.get('error_code') ?? params.get('error');
    if (!code) return null;
    history.replaceState(null, '', location.pathname);
    if (/otp_expired/.test(code))
      return 'Ese enlace ya venció o ya se usó (cada enlace nuevo anula los anteriores). Pedí uno nuevo y abrí el último que llegue, en este mismo navegador.';
    return `El enlace no pudo iniciar sesión: ${params.get('error_description')?.replace(/\+/g, ' ') ?? code}`;
  });
  const [userId, setUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(!supabase);
  // Published on claude.ai, books live in the page's shared database; elsewhere, in this browser.
  const [pageDb, setPageDb] = useState<Db | null | undefined>(undefined);
  useEffect(() => {
    void sharedDb().then(setPageDb);
  }, []);
  // On the shared page, also who is here (room) and their names and colours (user).
  const [pagePeople, setPagePeople] = useState<{ room: Room; users: Users | null; me: { name: string; color: string } | null } | null>(null);
  useEffect(() => {
    if (!pageDb) return;
    void (async () => {
      const [room, users] = await Promise.all([pageCapability<Room>('room'), pageCapability<Users & { me(): Promise<{ name: string; color: string }> }>('user')]);
      if (!room) return;
      const me = users ? await users.me().catch(() => null) : null;
      setPagePeople({ room, users, me: me?.name ? me : me ? { ...me, name: '' } : null });
    })();
  }, [pageDb]);
  const store: Store = useMemo(
    () => (supabase && userEmail ? cloudStore(supabase) : pageDb ? sharedStore(pageDb) : localStore),
    [userEmail, pageDb],
  );

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setUserEmail(data.session?.user.email ?? null);
      setUserId(data.session?.user.id ?? null);
      setAuthChecked(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      setUserEmail(session?.user.email ?? null);
      if (session) setAuthNotice(null);
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const [book, setBook] = useState(() => Book.fromWorkbook(newWorkbook()));
  const wb = useSyncExternalStore(book.subscribe, () => book.snapshot);
  // Groups: the one being edited (its cells can change); every other group holds back edits.
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const openGroupRef = useRef(openGroup);
  openGroupRef.current = openGroup;
  const edit = useCallback(
    (e: Edit) => {
      const hit = blockedBy(book.snapshot, e, openGroupRef.current);
      if (hit) return notify(lockedText(hit));
      const student = studentBlocks(book.snapshot, e);
      if (student) return notify(student);
      book.edit(e);
    },
    [book],
  );
  // What each tool does, in a tip when the mouse rests on it.
  useEffect(() => installTips(document), []);
  // Each press, release or key starts a new undo step (see Book.newStep): two quick actions are
  // undone one at a time, and a field saved on release is undone apart from the button pressed.
  useEffect(() => {
    const step = () => book.newStep();
    const events = ['pointerdown', 'pointerup', 'keydown'] as const;
    events.forEach((t) => window.addEventListener(t, step, true));
    // The panels in a window apart: the same steps, and undo and redo there too.
    Object.assign(popoutKeys, { step, undo: () => book.undo(), redo: () => book.redo() });
    setNoticeUndo(() => book.undo());
    return () => {
      events.forEach((t) => window.removeEventListener(t, step, true));
      setNoticeUndo(null);
    };
  }, [book]);
  const [owner, setOwner] = useState<string | undefined>();

  const [sheetId, setSheetId] = useState(wb.sheets[0].id);
  const sheet = wb.sheets.find((s) => s.id === sheetId) ?? wb.sheets[0];
  const [sel, setSel] = useState<Selection>({ anchor: { r: 0, c: 0 }, focus: { r: 0, c: 0 } });
  const [selMode, setSelMode] = useState<'extend' | 'add' | null>(null);
  const [editing, setEditing] = useState<{ initial: string; point?: Pointed } | null>(null);
  const [mode, setMode] = useState<ModeId>(() => (authNotice ? 'compartir' : 'datos'));
  // The first time in this browser: how to start (empty, a file, an example).
  const [welcome, setWelcome] = useState(() => !authNotice && !readPref('cells:welcomed', false));
  const [show, setShowState] = useState<ShowOptions>(() => ({ ...DEFAULT_SHOW, ...readPref('cells:show', {}) }));
  // Programas, the totals and the program's Gráfico read the Exacto switch from here.
  setExactDisplay(!!show.exact);
  const toggleExact = () => setShow({ ...show, exact: !show.exact });
  setExactToggle(toggleExact);
  const toggleExactRef = useRef(toggleExact);
  toggleExactRef.current = toggleExact;
  const setShow = (next: ShowOptions) => {
    setShowState(next);
    writePref('cells:show', next);
  };
  const [themePref, setThemePrefState] = useState<ThemePref>(() => readPref('cells:theme', 'dark'));
  const setThemePref = (t: ThemePref) => {
    setThemePrefState(t);
    writePref('cells:theme', t);
  };
  const theme = useResolvedTheme(themePref);
  const [uiScalePref, setUiScalePrefState] = useState<UiScalePref>(() => readPref<UiScalePref>('cells:uiScale', 'auto'));
  /** The size in use now (Automático follows the window). */
  const [uiScaleNow, setUiScaleNow] = useState(1);
  const setUiScalePref = (s: UiScalePref) => {
    setUiScalePrefState(s);
    writePref('cells:uiScale', s);
  };
  useEffect(() => {
    const apply = () => {
      const s = uiScalePref === 'auto' ? autoScale(window.innerWidth) : uiScalePref;
      setUiScale(s);
      setUiScaleNow(s);
    };
    apply();
    if (uiScalePref !== 'auto') return;
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [uiScalePref]);
  const [panelOpen, setPanelOpenState] = useState(() => readPref('cells:panelOpen', true));
  const setPanelOpen = (v: boolean) => {
    setPanelOpenState(v);
    writePref('cells:panelOpen', v);
  };
  // Sizes chosen by dragging: the left panel's width and the equation area's height.
  const [panelW, setPanelW] = useState(() => readPref('cells:panelW', PANEL_W.normal));
  // Densidad (Vista): on the page's root, so the menus drawn over everything follow it too.
  const density = show.density ?? 'compacta';
  useEffect(() => {
    document.documentElement.dataset.density = density;
  }, [density]);
  // Letras (Vista): numbers' letter and the app's own letter; the defaults set nothing.
  const numFont = show.numFont ?? 'mono';
  const uiFont = show.uiFont ?? '';
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.numFont = numFont;
    if (uiFont) {
      ensureFont(uiFont);
      root.style.setProperty('--sans', `'${uiFont.replace(/'/g, '')}', system-ui, sans-serif`);
    } else root.style.removeProperty('--sans');
  }, [numFont, uiFont]);
  const [eqH, setEqH] = useState<number | null>(() => readPref<number | null>('cells:eqH', null));
  const [pgH, setPgH] = useState<number | null>(() => readPref<number | null>('cells:pgH', null));
  /** The Esquema and Programa panels: under the sheet or at its right, folded, pinned, or in a window of their own. */
  const displays = useDisplays();
  const [programPick, setProgramId] = useState<string | null>(null);
  const [sheetZoom, setSheetZoomState] = useState(() => readPref('cells:sheetZoom', 1));
  const setSheetZoom = (z: number) => {
    setSheetZoomState(z);
    writePref('cells:sheetZoom', z);
  };
  const [eqZoom, setEqZoomState] = useState(() => readPref('cells:eqZoom', 1));
  const setEqZoom = (z: number) => {
    setEqZoomState(z);
    writePref('cells:eqZoom', z);
  };
  // Notation (the formula as math, under the formula bar): on or off, its level, and what it
  // lights up in the sheet. With it on, resting the pointer on a cell shows its equation.
  const [notationOn, setNotationOnState] = useState(() => readPref('cells:notation', false));
  const setNotationOn = (on: boolean) => {
    setNotationOnState(on);
    writePref('cells:notation', on);
  };
  const [ntLevel, setNtLevelState] = useState<Level>(() => readPref<Level>('cells:notationLevel', 'names'));
  const setNtLevel = (l: Level) => {
    setNtLevelState(l);
    writePref('cells:notationLevel', l);
  };
  const [ntVars, setNtVarsState] = useState<VarStyle>(() => readPref<VarStyle>('cells:notationVars', 'names'));
  const setNtVars = (v: VarStyle) => {
    setNtVarsState(v);
    writePref('cells:notationVars', v);
  };
  const [ntMark, setNtMark] = useState<Highlight | null>(null);
  const [ntBreaks, setNtBreaks] = useState<string[]>([]);
  const [hoverCell, setHoverCell] = useState<{ key: string; rect: DOMRect } | null>(null);
  const onHoverCell = useCallback((key: string | null, rect: DOMRect | null) => setHoverCell(key && rect ? { key, rect } : null), []);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [insertFn, setInsertFn] = useState(false);
  const [sizing, setSizing] = useState(false);
  const [printing, setPrinting] = useState(false);
  // Análisis de contexto: the active cell's row and column on a heat scale, while it is on.
  const [contextOn, setContextOn] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Alt+C: Análisis de contexto on and off.
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === 'KeyC') {
        e.preventDefault();
        setContextOn((on) => !on);
        return;
      }
      // Ctrl+P: Cells' own print screen (the pages of the sheet), not the browser's print of the app.
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPrinting(true);
        return;
      }
      // Ctrl+Mayús+F: fractions (Exacto) or decimals, everywhere at once.
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.code === 'KeyF') {
        e.preventDefault();
        toggleExactRef.current();
        return;
      }
      if (e.shiftKey && e.key === 'F3') {
        e.preventDefault();
        setInsertFn(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      // F9: calculate now (one more round, or one sweep when iterating step by step).
      // Ctrl+Alt+F9: everything again from zero, as Excel's full recalculation.
      if (e.key === 'F9') {
        e.preventDefault();
        if (e.ctrlKey && e.altKey) restartCalc.current();
        setRecalcTick((t) => t + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [recalcTick, setRecalcTick] = useState(0);
  const restartCalc = useRef(() => {});
  // Paso a paso: each recalculation does a single sweep of the loops, and F9 does the next one.
  const [stepIter, setStepIterState] = useState(() => readPref('cells:stepIter', false));
  const setStepIter = (on: boolean) => {
    // Turned on, the loops start again from zero, to watch the solution form pass by pass.
    if (on) restartCalc.current();
    setStepIterState(on);
    writePref('cells:stepIter', on);
  };
  const [renaming, setRenaming] = useState<string | null>(null);
  // The last fill, while its cells are still as it left them: its options button can redo it another way.
  const [lastFill, setLastFill] = useState<{ sheetId: string; src: Rect; dest: Rect; before: Sheet['cells']; mode: FillMode; after?: Workbook } | null>(null);
  const [deletingSheet, setDeletingSheet] = useState<string | null>(null);
  const [eqDepth, setEqDepth] = useState(3);
  // The level of the diagram (Celda · Zona · Hoja · Libro); it opens on the chosen cell.
  const [eqLevel, setEqLevel] = useState<EqLevel>('celda');
  const [eqZone, setEqZone] = useState<string | null>(null);
  const [findings, setFindings] = useState<Finding[] | null>(null);
  // The semáforo: the sheet painted by the audit, kept up to date while it's on.
  const [semOn, setSemOn] = useState(false);
  const [eqLines, setEqLinesState] = useState<LineOptions>(() => ({ ...DEFAULT_LINES, ...readPref<Partial<LineOptions>>('cells:eqLines', {}) }));
  const setEqLines = (v: LineOptions) => {
    setEqLinesState(v);
    writePref('cells:eqLines', v);
  };
  // The Esquema can stay on one chosen cell (to keep it in view while working elsewhere) instead of following the active one.
  // Kept in this browser, for the book it was set in.
  const [eqFixedPref, setEqFixedPref] = useState<{ book: string; sheetId: string; key: string } | null>(() => readPref('cells:eqFixed', null));
  const eqFixed = eqFixedPref && eqFixedPref.book === wb.id ? eqFixedPref : null;
  const setEqFixed = (cell: { sheetId: string; key: string } | null) => {
    const v = cell && { book: wb.id, ...cell };
    setEqFixedPref(v);
    writePref('cells:eqFixed', v);
  };
  // Its strip's buttons go behind a "⋯" button when the panel is narrow.
  const [eqNarrow, eqStripRef] = useNarrow(1100);
  const [eqPlot, setEqPlotState] = useState(() => readPref('cells:eqPlot', false));
  const setEqPlot = (v: boolean) => {
    setEqPlotState(v);
    writePref('cells:eqPlot', v);
  };
  // Small charts in the diagram: in every formula and number, or only the ones chosen with a right click.
  // The new Esquema, drawn by motor-esquemas' main, in R2 or R3 (kept in this browser).
  const [eqMotor, setEqMotorState] = useState(() => readPref('cells:eqMotor', false));
  const setEqMotor = (v: boolean) => {
    setEqMotorState(v);
    writePref('cells:eqMotor', v);
  };
  const [eqPiel, setEqPielState] = useState<'r2' | 'r3'>(() => (readPref<string>('cells:eqPiel', 'r3') === 'r2' ? 'r2' : 'r3'));
  const setEqPiel = useCallback((v: 'r2' | 'r3') => {
    setEqPielState(v);
    writePref('cells:eqPiel', v);
  }, []);
  const [eqSparksAll, setEqSparksAllState] = useState(() => readPref('cells:eqSparksAll', false));
  const setEqSparksAll = (v: boolean) => {
    setEqSparksAllState(v);
    writePref('cells:eqSparksAll', v);
  };
  const [eqCharts, setEqChartsState] = useState<string[]>(() => readPref<string[]>('cells:eqCharts', []));
  const setEqCharts = useCallback((v: string[]) => {
    setEqChartsState(v);
    writePref('cells:eqCharts', v);
  }, []);
  const [eqCrossings, setEqCrossings] = useState(0);
  const onEqLayout = useCallback((info: { crossings: number }) => setEqCrossings(info.crossings), []);
  // The chart being edited in the Gráficos panel (charts are saved in the sheet, as in Excel and Sheets).
  const [chartId, setChartId] = useState<string | null>(null);
  // The right dock: charts, canvases and 3D views of the sheet, in a panel that folds.
  const [dock, setDockState] = useState<DockState>(() => {
    const tab = readPref<string>('cells:dockTab', 'graficos');
    return { open: readPref('cells:dockOpen', false), tab: isDockTab(tab) ? tab : 'graficos' };
  });
  const dockRef = useRef(dock);
  /** The left panel was folded by Programas opening (and opens again when it closes). */
  const foldedForPrograms = useRef(false);
  const setDock = useCallback((next: DockState) => {
    // Programas opening on the right: the left panel folds, to leave room for the editor beside the sheet.
    // It opens again when Programas closes, if it was open before.
    const prev = dockRef.current;
    const inPrograms = (d: DockState) => d.open && d.tab === 'programas';
    if (inPrograms(next) && !inPrograms(prev)) {
      foldedForPrograms.current = readPref('cells:panelOpen', true);
      if (foldedForPrograms.current) {
        setPanelOpenState(false);
        writePref('cells:panelOpen', false);
        if (!readPref('cells:toldProgramsFold', false)) {
          writePref('cells:toldProgramsFold', true);
          notify('Se plegó el panel de la izquierda para dar lugar al editor de programas. Vuelve a abrirse al salir de Programas.');
        }
      }
    } else if (!inPrograms(next) && inPrograms(prev) && foldedForPrograms.current) {
      foldedForPrograms.current = false;
      setPanelOpenState(true);
      writePref('cells:panelOpen', true);
    }
    dockRef.current = next;
    setDockState(next);
    writePref('cells:dockOpen', next.open);
    writePref('cells:dockTab', next.tab);
  }, []);
  const showDock = useCallback((tab: DockTab, focus?: string | null) => setDock({ open: true, tab, focus }), [setDock]);

  const [ready, setReady] = useState(false);
  const [books, setBooks] = useState<WorkbookSummary[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('saved');

  const refreshBooks = useCallback(() => store.list().then(setBooks).catch(() => setBooks([])), [store]);

  const open = useCallback(
    async (stored: StoredBook) => {
      const next = bookFrom(stored);
      // A workbook from before collaboration gets its shared document saved right away.
      if (!stored.state) await store.save(next).catch(() => setSaveState('error'));
      setBook(next);
      setOwner(stored.owner);
      setSheetId(next.snapshot.sheets[0].id);
      setSel({ anchor: { r: 0, c: 0 }, focus: { r: 0, c: 0 } });
      setEditing(null);
      // On a phone the panels sit below the sheet: go back up to see the book just opened.
      if (window.matchMedia?.('(max-width: 900px)').matches) window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [store],
  );

  // Boot (and re-boot when signing in/out): open the most recent workbook, or create the example.
  useEffect(() => {
    if (!authChecked || pageDb === undefined) return;
    let cancelled = false;
    (async () => {
      let list = await store.list().catch(() => []);
      // First time on the shared page: bring along the books this browser saved before.
      if (store.kind === 'shared' && !list.length) {
        for (const summary of await localStore.list().catch(() => [])) {
          const stored = await localStore.load(summary.id).catch(() => null);
          if (stored) await store.save(bookFrom(stored)).catch(() => {});
        }
        list = await store.list().catch(() => []);
      }
      if (cancelled) return;
      const first = (list[0] && (await store.load(list[0].id).catch(() => null))) || { wb: sampleWorkbook() };
      if (cancelled) return;
      await open(first);
      setReady(true);
      refreshBooks();
    })();
    return () => {
      cancelled = true;
    };
  }, [store, authChecked, pageDb, open, refreshBooks]);

  // Autosave shortly after each change made here. Changes from others are saved by whoever made them.
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      timer = undefined;
      store
        .save(book)
        .then(() => {
          setSaveState('saved');
          announceSaved(book.snapshot.id);
          refreshBooks();
        })
        .catch(() => setSaveState('error'));
    };
    const onUpdate = (_u: Uint8Array, origin: unknown) => {
      if (!book.isLocal(origin)) return;
      setSaveState('saving');
      clearTimeout(timer);
      timer = setTimeout(save, store.saveDelay ?? 600);
    };
    book.doc.on('update', onUpdate);
    return () => {
      book.doc.off('update', onUpdate);
      if (timer) {
        clearTimeout(timer);
        save(); // don't lose the last edit when switching workbooks
      }
    };
  }, [book, ready, store, refreshBooks]);

  // Changes other people saved to this book on the shared page.
  useEffect(() => {
    if (!ready || !store.watch) return;
    return store.watch(book.snapshot.id, (update) => book.merge(update));
  }, [book, ready, store]);

  // Live collaboration: other tabs of this browser, or (with the cloud) everyone invited.
  const me = useMemo(() => {
    const base = makeMe(userEmail);
    const fromPage = pagePeople?.me;
    return fromPage ? { ...base, name: fromPage.name || base.name, color: fromPage.color || base.color } : base;
  }, [userEmail, pagePeople]);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [collab, setCollab] = useState<CollabState>('tabs');
  const providerRef = useRef<ReturnType<typeof connect> | null>(null);

  useEffect(() => {
    if (!ready) return;
    const id = book.snapshot.id;
    const transport =
      store.kind === 'cloud' && supabase
        ? cloudTransport(supabase, id, me.id)
        : store.kind === 'shared' && pagePeople
          ? roomTransport(pagePeople.room, pagePeople.users, id, pagePeople.me ? { c: me.color, t: Date.now() } : undefined)
          : tabTransport(id);
    setCollab(store.kind === 'cloud' ? 'cloud' : store.kind === 'shared' ? 'shared' : 'tabs');
    transport.ready.catch(() => setCollab('offline'));
    const provider = connect(book, transport, me, setPeers);
    providerRef.current = provider;
    return () => {
      provider.close();
      providerRef.current = null;
      setPeers([]);
    };
  }, [book, ready, store, me, pagePeople]);

  useEffect(() => {
    providerRef.current?.moveCursor({ sheetId: sheet.id, r: activeOf(sel).r, c: activeOf(sel).c });
  }, [sheet.id, activeOf(sel).r, activeOf(sel).c, book, ready, me]); // eslint-disable-line react-hooks/exhaustive-deps

  // Who can edit this workbook (cloud only; the owner manages the list).
  const isOwner = store.kind === 'cloud' && !!userId && owner === userId;
  const [members, setMembers] = useState<string[]>([]);
  useEffect(() => {
    setMembers([]);
    if (isOwner && supabase) listMembers(supabase, wb.id).then(setMembers).catch(() => setMembers([]));
  }, [isOwner, wb.id]);

  // The book's history: a version as it was opened, then one every 10 minutes of editing.
  useAutoVersions(wb, ready);

  // Iterative calculation goes on from the last result, so each recalculation converges further.
  // Sliders: while they play, their values are laid over the book for the calculation only; when
  // one stops, its value is saved in one step (unless the cell is protected: then it goes back).
  const sliders = useSliders(wb, (id, value) => {
    const [sheetId, key] = [id.slice(0, id.indexOf('!')), id.slice(id.indexOf('!') + 1)];
    const prev = book.snapshot.sheets.find((s) => s.id === sheetId)?.cells[key]?.raw ?? '';
    const e: Edit = { type: 'setCell', sheetId, key, raw: withSliderValue(prev, value) };
    if (blockedBy(book.snapshot, e, openGroupRef.current) || studentBlocks(book.snapshot, e)) return;
    book.edit(e);
  });
  const calcWb = useMemo(() => withOverrides(wb, sliders.overrides), [wb, sliders.overrides]);
  const lastValues = useRef<Computed | undefined>(undefined);
  // The last calculation, so asking again for the same one (React may) doesn't iterate twice, and
  // the sweeps done since starting from zero (Paso a paso counts them).
  const lastCalc = useRef<{ wb: Workbook; tick: number; step: boolean; ev: Evaluation; sweeps: number } | null>(null);
  restartCalc.current = () => {
    lastValues.current = undefined;
    if (lastCalc.current) lastCalc.current = { ...lastCalc.current, wb: newWorkbook(), tick: -1, sweeps: 0 };
  };
  const evaluation = useMemo(() => {
    const prev = lastCalc.current;
    if (prev && prev.wb === calcWb && prev.tick === recalcTick && prev.step === stepIter) return prev.ev;
    const stepWb = stepIter ? { ...calcWb, calc: { ...calcWb.calc, maxIterations: 1 } } : calcWb;
    const ev = evaluateWorkbook(stepWb, lastValues.current);
    lastValues.current = ev.values;
    // Counted until «Empezar de cero» (an edit goes on from the values there are, as in Excel).
    const sweeps = (prev?.sweeps ?? 0) + (ev.iteration?.iterations ?? 0);
    lastCalc.current = { wb: calcWb, tick: recalcTick, step: stepIter, ev, sweeps };
    return ev;
  }, [calcWb, recalcTick, stepIter]);
  const sweepCount = lastCalc.current?.sweeps ?? 0;
  sliders.watch(evaluation);
  // COTIZACION: brings the dollar, inflation… the formulas ask for (see quotes/).
  const quotes = useQuotes(book, wb, evaluation.quotes, ready);
  // ENLACE: values of other books of this store (see links/).
  const links = useLinks(book, wb, evaluation.links, store, ready);
  const loadBook = useCallback((id: string) => snapshotOf((x) => store.load(x), id).catch(() => null), [store]);
  const outside = useMemo(() => outsideCells(evaluation, wb, sheet.id), [evaluation, wb, sheet.id]);
  // A loop that didn't settle within one recalculation goes on by itself (a few rounds after each
  // change), as Excel does while you let it finish; the status bar says it's still iterating.
  const autoRounds = useRef(0);
  const lastWb = useRef(calcWb);
  if (lastWb.current !== calcWb) {
    lastWb.current = calcWb;
    autoRounds.current = 0;
  }
  const iterating = !stepIter && !!evaluation.iteration && !evaluation.iteration.converged && autoRounds.current < MAX_AUTO_ROUNDS;
  useEffect(() => {
    if (!iterating) return;
    const t = window.setTimeout(() => {
      autoRounds.current++;
      setRecalcTick((n) => n + 1);
    }, 60);
    return () => window.clearTimeout(t);
  }, [evaluation, iterating]);
  const values = evaluation.values[sheet.id] ?? {};
  // A matrix that spilled from a formula: the cell that holds it and the area it covers.
  const spilled = useMemo(() => spillTargets(evaluation.spills[sheet.id]), [evaluation, sheet.id]);
  const matrices = useMemo(() => (show.matrices ? matrixMarks(wb, sheet, evaluation.spills) : []), [show.matrices, wb, sheet, evaluation]);
  const approx = useMemo(() => {
    const prefix = `${sheet.id}!`;
    return new Set([...evaluation.approx].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)));
  }, [evaluation, sheet.id]);
  const calcNotes = useMemo(() => {
    const prefix = `${sheet.id}!`;
    const out: Record<string, string> = {};
    for (const [k, n] of evaluation.notes ?? []) if (k.startsWith(prefix)) out[k.slice(prefix.length)] = n;
    return out;
  }, [evaluation, sheet.id]);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const openFile = async (file: File) => {
    setBusy(`Abriendo ${file.name}…`);
    try {
      if (/\.(xlsx|xlsm)$/i.test(file.name)) {
        const { readXlsx } = await import('./io/xlsx');
        const result = await readXlsx(await file.arrayBuffer(), file.name);
        await open({ wb: result.wb });
        setReport(result.report);
      } else {
        const next = newWorkbook(file.name.replace(/\.[^.]+$/, ''));
        const rows = parseCsv(await file.text());
        next.sheets[0].rows = Math.max(100, rows.length + 20);
        rows.forEach((row, r) => row.forEach((raw, c) => raw && (next.sheets[0].cells[toKey(r, c)] = { raw })));
        await open({ wb: next });
        setReport(null);
      }
      refreshBooks();
      setBusy(null);
    } catch (e) {
      // Shown in the Archivo panel; published pages ignore alert().
      setBusy(`No se pudo abrir ${file.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const exportXlsx = async () => {
    setBusy('Preparando el .xlsx…');
    try {
      const { writeXlsx } = await import('./io/xlsx');
      const data = await writeXlsx(wb, evaluation.values, !!evaluation.iteration, evaluation.spills);
      download(`${wb.name}.xlsx`, data, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } finally {
      setBusy(null);
    }
  };
  const rect = rectOf(sel.anchor, sel.focus);
  // Ctrl + click keeps several blocks selected: formats and clearing reach all of them.
  const blocks = blocksOf(sel);
  const editSel = (e: Edit) => {
    const fanOut = (e.type === 'format' || e.type === 'clear' || e.type === 'borders' || e.type === 'clearFormat') && e.sheetId === sheet.id && blocks.length > 1 && e.rect.r0 === rect.r0 && e.rect.c0 === rect.c0 && e.rect.r1 === rect.r1 && e.rect.c1 === rect.c1;
    if (!fanOut) return edit(e);
    for (const b of blocks) edit({ ...e, rect: b });
  };
  // The fill options go away with any other change, another selection or another sheet.
  useEffect(() => {
    if (!lastFill) return;
    if (!lastFill.after) setLastFill({ ...lastFill, after: wb });
    else if (lastFill.after !== wb) setLastFill(null);
  }, [wb, lastFill]);
  const fillShown = lastFill && lastFill.sheetId === sheet.id && rect.r0 === lastFill.dest.r0 && rect.r1 === lastFill.dest.r1 && rect.c0 === lastFill.dest.c0 && rect.c1 === lastFill.dest.c1 ? lastFill : null;
  const fillMenu = fillShown
    ? {
        dest: fillShown.dest,
        mode: fillShown.mode,
        choose: (mode: FillMode) => {
          edit({ type: 'replaceRect', sheetId: fillShown.sheetId, rect: fillShown.dest, cells: fillCells(fillShown.before, fillShown.src, fillShown.dest, mode) });
          setLastFill({ ...fillShown, mode, after: undefined });
        },
      }
    : undefined;
  // With a range selected, the equation diagram draws every formula in it.
  const eqRoots = useMemo(() => {
    if (rect.r0 === rect.r1 && rect.c0 === rect.c1) return undefined;
    if ((rect.r1 - rect.r0 + 1) * (rect.c1 - rect.c0 + 1) > MAX_EQ_RANGE) return undefined;
    const keys = [...rectKeys(rect)].filter((k) => /^=./.test(sheet.cells[k]?.raw ?? ''));
    return keys.map((key) => ({ sheetId: sheet.id, key }));
  }, [rect.r0, rect.r1, rect.c0, rect.c1, sheet]); // eslint-disable-line react-hooks/exhaustive-deps
  const active = activeOf(sel);
  const activeKey = toKey(active.r, active.c);
  const [groupMenu, setGroupMenu] = useState<{ group: CellGroup; x: number; y: number } | null>(null);
  const [cellMenu, setCellMenu] = useState<{ x: number; y: number; on: MenuOn } | null>(null);
  const editedGroup = openGroup ? sheet.layout?.groups?.find((g) => g.id === openGroup) : undefined;
  // The group closes when the selection leaves it (or its sheet), as in a modeler.
  useEffect(() => {
    if (openGroup && (!editedGroup || !inRect(editedGroup.rect, active.r, active.c))) setOpenGroup(null);
  }, [openGroup, editedGroup, active.r, active.c]);
  // Units: worked out only when the book has any (a book without units costs nothing).
  const unitResult = useMemo(() => (hasUnits(wb) ? inferUnits(wb) : null), [wb]);
  const sheetUnits = useMemo(
    () => (unitResult ? { units: unitResult.units[sheet.id] ?? {}, issues: unitResult.issues[sheet.id] ?? {} } : undefined),
    [unitResult, sheet.id],
  );
  const lights = useMemo(
    () => (semOn ? semaphore(sheet, [...auditWorkbook(wb, evaluation), ...auditData(wb, evaluation, unitResult)]) : undefined),
    [semOn, sheet, wb, evaluation, unitResult],
  );
  // It goes away when another tool is chosen (a panel, another sheet) or with Esc.
  useEffect(() => setContextOn(false), [mode, sheet.id]);
  useEffect(() => {
    if (!contextOn) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setContextOn(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [contextOn]);
  // The header and total rows of pivot tables, drawn apart.
  const pivots = useMemo(() => pivotLook(sheet, values, evaluation.spills[sheet.id] ?? {}), [sheet, values, evaluation.spills]);
  const context = useMemo(
    () => (contextOn && !editing ? contextAt(sheet, values, sheetUnits?.units, active.r, active.c) : null),
    [contextOn, editing, sheet, values, sheetUnits, active.r, active.c],
  );
  // Exercise mode: the answer cells, the check, and what a student can't write.
  const ex = sheet.exercise;
  const studentLocked = !!ex?.on && !ex.answers[activeKey];
  const [exChecked, setExChecked] = useState(false);
  useEffect(() => setExChecked(false), [sheet.id, ex?.on]);
  const exResult = useMemo(
    () => (ex?.on && (exChecked || ex.instant) ? checkExercise(wb, sheet.id, evaluation.values) : null),
    [ex, exChecked, wb, sheet.id, evaluation],
  );
  const exMarks = useMemo(() => {
    if (!ex) return undefined;
    return Object.fromEntries(
      Object.entries(ex.answers).map(([k, a]) => {
        const got = exResult?.cells[k];
        return [k, { state: !ex.on ? 'teacher' : got === 'right' || got === 'wrong' ? got : 'answer', hint: a.hint } as const];
      }),
    );
  }, [ex, exResult]);
  const activeLocked = (() => {
    const g = groupAt(sheet.layout?.groups, active.r, active.c);
    return g && g.id !== openGroup ? g : undefined;
  })();
  // A value with a unit is edited as it reads, "12 kN" (a formula's unit is its cell's format).
  const activeRaw = (() => {
    const c = sheet.cells[activeKey];
    const raw = c?.raw ?? '';
    return c?.fmt?.unit && raw && !raw.startsWith('=') ? `${raw} ${c.fmt.unit}` : raw;
  })();
  // Like Excel's status bar: totals of the selected numbers, when more than one cell is selected.
  const selStats = useMemo(() => {
    if (blocks.length === 1 && rect.r0 === rect.r1 && rect.c0 === rect.c1) return null;
    let sum = 0, nums = 0, count = 0, min = Infinity, max = -Infinity;
    // A big block (a whole sheet, columns) looks only at the cells that have a value; a small one at each of its cells.
    const area = blocks.reduce((t, b) => t + (b.r1 - b.r0 + 1) * (b.c1 - b.c0 + 1), 0);
    const keys: string[] = [];
    if (area > Object.keys(values).length) {
      for (const k of Object.keys(values)) {
        const p = parseKey(k);
        if (blocks.some((b) => p.r >= b.r0 && p.r <= b.r1 && p.c >= b.c0 && p.c <= b.c1)) keys.push(k);
      }
    } else {
      const seen = new Set<string>();
      for (const b of blocks)
        for (let r = b.r0; r <= b.r1; r++)
          for (let c = b.c0; c <= b.c1; c++) {
            const k = toKey(r, c);
            if (!seen.has(k)) {
              seen.add(k);
              keys.push(k);
            }
          }
    }
    {
      for (const k of keys) {
        const v = values[k];
        if (v === null || v === undefined || v === '') continue;
        count++;
        if (typeof v === 'number') {
          nums++;
          sum += v;
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
    }
    return nums ? { sum, avg: sum / nums, min, max, count, nums } : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(blocks), values]);

  const [formulaDraft, setFormulaDraft] = useState<string | null>(null);
  // The formula bar's draft, read by its blur and by a click on another cell (both can come
  // before React shows the latest state).
  const draftRef = useRef<{ text: string; key: string; sheetId: string } | null>(null);
  const barInput = useRef<HTMLInputElement>(null);
  const gridZoom = useRef<{ fitSelection(): void } | null>(null);
  const saveDraft = () => {
    const d = draftRef.current;
    draftRef.current = null;
    if (d && d.text !== (wb.sheets.find((x) => x.id === d.sheetId)?.cells[d.key]?.raw ?? '')) edit({ type: 'setCell', sheetId: d.sheetId, key: d.key, raw: d.text });
  };
  const focusGrid = () => document.querySelector<HTMLElement>('.grid-scroll')?.focus({ preventScroll: true });

  const actions: GridActions = {
    select: (s) => {
      saveDraft();
      setSel(s);
      setFormulaDraft(null);
    },
    startEdit: (initial, point) => {
      const g = groupAt(sheet.layout?.groups, active.r, active.c);
      if (g && g.id !== openGroup) return notify(lockedText(g));
      if (studentLocked) return notify('En modo alumno solo se escriben las celdas de respuesta (las amarillas).');
      setEditing({ initial: initial ?? activeRaw, ...(point ? { point } : {}) });
    },
    commitEdit: (raw, move) => {
      setEditing(null);
      // Ctrl+Enter: the same entry in every cell of the block (references move as when filling).
      if (move === 'all' && (rect.r1 > rect.r0 || rect.c1 > rect.c0)) {
        const a = activeOf(sel);
        const src = { r0: a.r, c0: a.c, r1: a.r, c1: a.c };
        const cells = { ...sheet.cells, [activeKey]: { ...sheet.cells[activeKey], raw } };
        return edit({ type: 'replaceRect', sheetId: sheet.id, rect, cells: fillCells(cells, src, rect, 'copy') });
      }
      if (raw !== activeRaw) edit({ type: 'setCell', sheetId: sheet.id, key: activeKey, raw });
      // In a selected block, Enter and Tab walk through it (data entry), keeping it selected.
      if (move !== 'none' && move !== 'all') {
        const walked = stepInBlock(sel, move);
        if (walked) return setSel(walked);
      }
      const f = activeOf(sel);
      const next =
        move === 'down' ? { r: Math.min(f.r + 1, sheet.rows - 1), c: f.c }
        : move === 'up' ? { r: Math.max(f.r - 1, 0), c: f.c }
        : move === 'right' ? { r: f.r, c: Math.min(f.c + 1, sheet.cols - 1) }
        : move === 'left' ? { r: f.r, c: Math.max(f.c - 1, 0) }
        : f;
      setSel({ anchor: next, focus: next });
    },
    cancelEdit: () => setEditing(null),
    clear: () => editSel({ type: 'clear', sheetId: sheet.id, rect }),
    undo: () => book.undo(),
    redo: () => book.redo(),
    toggleBold: () => {
      const bold = !sheet.cells[activeKey]?.fmt?.bold;
      editSel({ type: 'format', sheetId: sheet.id, rect, patch: { bold } });
    },
    shortcut: (name) => {
      const fmt = sheet.cells[activeKey]?.fmt;
      if (name === 'italic') return editSel({ type: 'format', sheetId: sheet.id, rect, patch: { italic: !fmt?.italic } });
      if (name === 'underline') return editSel({ type: 'format', sheetId: sheet.id, rect, patch: { underline: !fmt?.underline } });
      if (name === 'formulas') return setShow({ ...show, formulas: !show.formulas });
      const now = new Date(), two = (n: number) => String(n).padStart(2, '0');
      const raw = name === 'date' ? `${two(now.getDate())}/${two(now.getMonth() + 1)}/${now.getFullYear()}` : `${two(now.getHours())}:${two(now.getMinutes())}`;
      editSel({ type: 'setCell', sheetId: sheet.id, key: activeKey, raw });
    },
    addRows: () => edit({ type: 'addRows', sheetId: sheet.id, count: 50 }),
    addCols: () => edit({ type: 'addCols', sheetId: sheet.id, count: 10 }),
    groupMenu: (group, x, y) => setGroupMenu({ group, x, y }),
    contextMenu: (x, y, on) => setCellMenu({ x, y, on }),
    toggleSlider: (key) => sliders.toggle(`${sheet.id}!${key}`),
    insertOrDelete: (kind) => {
      const rowsWhole = rect.c0 === 0 && rect.c1 === sheet.cols - 1;
      edit(structureEdit(sheet, rect, rowsWhole ? 'row' : 'col', kind));
      if (kind === 'delete') setSel({ anchor: { r: rect.r0, c: rect.c0 }, focus: { r: rect.r0, c: rect.c0 } });
    },
    closeGroup: () => setOpenGroup(null),
    switchSheet: (delta) => {
      const i = wb.sheets.findIndex((x) => x.id === sheet.id) + delta;
      if (i >= 0 && i < wb.sheets.length) setSheetId(wb.sheets[i].id);
    },
    // Read from the book itself: autofit sets several columns in a row.
    resizeColumn: (c, px) =>
      edit({ type: 'layout', sheetId: sheet.id, patch: { colWidths: { ...book.snapshot.sheets.find((x) => x.id === sheet.id)?.layout?.colWidths, [c]: px } } }),
    resizeRow: (r, px) => {
      const now = { ...book.snapshot.sheets.find((x) => x.id === sheet.id)?.layout?.rowHeights };
      if (px === null) delete now[r];
      else now[r] = px;
      edit({ type: 'layout', sheetId: sheet.id, patch: { rowHeights: now } });
    },
    moveBlock: async (src, to) => {
      const mv = { sheetId: sheet.id, src, to };
      const taken = coveredCells(sheet, mv);
      if (taken.length && !(await ask(`Se van a reemplazar ${taken.length === 1 ? 'la celda' : `${taken.length} celdas`} ${taken.slice(0, 6).join(', ')}${taken.length > 6 ? '…' : ''}.`, 'Reemplazar'))) return;
      edit({ type: 'moveBlock', ...mv });
      setSel({ anchor: { r: to.r, c: to.c }, focus: { r: to.r + src.r1 - src.r0, c: to.c + src.c1 - src.c0 } });
    },
    setFilter: (f) => edit({ type: 'layout', sheetId: sheet.id, patch: { autoFilter: f ?? undefined } }),
    sortRows: (rect, byCol, desc) => edit({ type: 'sortRows', sheetId: sheet.id, rect, byCol, desc }),
    fill: (src, dest) => {
      const before = sheet.cells;
      edit({ type: 'replaceRect', sheetId: sheet.id, rect: dest, cells: fillCells(before, src, dest) });
      setSel({ anchor: { r: dest.r0, c: dest.c0 }, focus: { r: dest.r1, c: dest.c1 } });
      setLastFill({ sheetId: sheet.id, src, dest, before, mode: 'auto' });
    },
  };

  // What this window copied last, so a paste moves its formulas (and a cut moves the cells).
  const clip = useRef<Clip | null>(null);
  const [clipMark, setClipMark] = useClipMark();
  const onCopy = (cut: boolean) => {
    clip.current = makeClip(sheet, rect, cut);
    setClipMark(clip.current);
    return clip.current.text;
  };

  const onPaste = (text: string, valuesOnly?: boolean) => {
    if (valuesOnly && isOwnClip(clip.current, text)) return tools.pasteSpecial('values');
    const block = pasteBlock(text, rect, clip.current);
    if (!block) return;
    const cut = clip.current?.cut && isOwnClip(clip.current, text) ? clip.current : null;
    // A cut is moved: its cells are emptied first (the same undo step as the paste).
    if (cut) {
      edit({ type: 'clear', sheetId: cut.sheetId, rect: cut.rect });
      clip.current = null;
      setClipMark(null);
    }
    edit({ type: 'paste', sheetId: sheet.id, ...block });
    const h = block.rows.length, w = Math.max(...block.rows.map((r) => r.length));
    if (h > 1 || w > 1) setSel({ anchor: { r: block.r, c: block.c }, focus: { r: block.r + h - 1, c: block.c + w - 1 } });
  };

  /** Programa → Gráfico → Datos a la hoja: the columns at the active cell, or over the live table at `at`. */
  const programToSheet: ToSheet = (make, at) => {
    const target = at && wb.sheets.some((x) => x.id === at.sheetId) ? at : at ? null : { sheetId: sheet.id, r: active.r, c: active.c };
    if (!target) {
      notify('La hoja de la tabla en vivo ya no está: exportá los datos de nuevo.');
      return null;
    }
    const { rows, live } = make(target);
    edit({ type: 'paste', sheetId: target.sheetId, r: target.r, c: target.c, rows });
    if (!at) {
      const w = Math.max(...rows.map((r) => r.length));
      setSel({ anchor: { r: target.r, c: target.c }, focus: { r: target.r + rows.length - 1, c: target.c + w - 1 } });
      notify(live ? `Los recorridos quedaron en ${toKey(target.r, target.c)}, con fórmulas del programa: los valores iniciales que agregues en el gráfico se suman como columnas nuevas.` : `Los recorridos quedaron en ${toKey(target.r, target.c)} (valores).`);
    }
    return target;
  };

  const tools = useEditTools({ wb, sheet, rect, values: evaluation.values, edit, setSel, clip, notify, startEdit: (initial, point) => actions.startEdit(initial, point) });

  // While a formula is written (in the cell or the formula bar), the sheet frames its references.
  const [cellDraft, setCellDraft] = useState<{ text: string; pointFrom: number | null } | null>(null);
  const [barFocused, setBarFocused] = useState(false);
  const [findHits, setFindHits] = useState<{ hits: string[]; current: number } | null>(null);
  useEffect(() => {
    if (!editing) setCellDraft(null);
  }, [editing]);
  const writing = editing ? cellDraft?.text ?? editing.initial : barFocused ? formulaDraft ?? activeRaw : null;
  const frames = useGridFrames({
    sheetId: sheet.id,
    sheetName: sheet.name,
    clip: clipMark,
    painter: tools.painter,
    formula: writing,
    pointFrom: editing ? cellDraft?.pointFrom ?? null : null,
    names: wb.names,
    find: findHits && findHits.hits.length ? findHits : null,
  });

  const exportCsv = () => {
    const used = usedRect(sheet);
    if (!used) return;
    const rows: string[][] = [];
    for (let r = 0; r <= used.r1; r++) {
      const row: string[] = [];
      for (let c = 0; c <= used.c1; c++) {
        const v = values[toKey(r, c)] ?? null;
        row.push(v === null ? '' : isError(v) ? v.error : String(v));
      }
      rows.push(row);
    }
    download(`${wb.name} - ${sheet.name}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
  };

  const signIn = async (email: string) => {
    if (!supabase) return 'La nube no está configurada.';
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href } });
    if (!error) return 'Listo: revisá tu email (también en spam) y abrí el enlace en este mismo navegador.';
    if (/rate limit/i.test(error.message) || error.status === 429)
      return 'Se mandaron demasiados enlaces seguidos. Usá el último que te llegó (mirá también en spam) o probá de nuevo en un rato.';
    return `No se pudo enviar: ${error.message}`;
  };

  const canvasEnv: CanvasEnv = { wb, sheet, evaluation, edit, selection: rectLabel(rect), activeKey };
  /** Shows a canvas where it lives (and opens it if it was closed). */
  const showCanvas = (spec: CanvasSpec) => {
    saveCanvas(canvasEnv, sheet, { ...spec, closed: false });
    if (placeOf(spec) === 'panel') showDock('lienzos', spec.id);
  };
  useDockAutoOpen(wb, sheet, dock, setDock);
  const placer = useImagePlacer({ sheet, at: { r: rect.r0, c: rect.c0 }, edit, diagram: () => diagramCanvas(wb, evaluation, theme), showDock });
  const images = sheet.layout?.images ?? [];

  // Programas: the program picked, or the book's first one.
  const programId = wb.programs?.some((x) => x.id === programPick) ? programPick : (wb.programs?.[0]?.id ?? null);
  const panelProps: PanelProps = {
    quotes,
    putActive: (raw) => edit({ type: 'setCell', sheetId: sheet.id, key: activeKey, raw }),
    links,
    loadBook,
    wb,
    sheet,
    values,
    evaluation,
    rect,
    edit: editSel,
    show,
    setShow,
    themePref,
    setThemePref,
    openGroup,
    setOpenGroup,
    exerciseResult: exResult,
    sliders,
    checkExercise: () => setExChecked(true),
    selectRect: (g) => setSel({ anchor: { r: g.r0, c: g.c0 }, focus: { r: g.r1, c: g.c1 } }),
    uiScale: uiScalePref,
    setUiScale: setUiScalePref,
    theme,
    showDock,
    recalc: () => setRecalcTick((t) => t + 1),
    restartCalc: () => {
      restartCalc.current();
      setRecalcTick((t) => t + 1);
    },
    stepIter,
    setStepIter,
    sweeps: sweepCount,
    insertFunction: (name) => setEditing({ initial: `=${name}(` }),
    books,
    openBook: async (id) => {
      const next = await store.load(id).catch(() => null);
      if (next) await open(next);
    },
    newBook: async () => {
      await open({ wb: newWorkbook() });
      refreshBooks();
    },
    openExample: async (example) => {
      await open({ wb: example });
      refreshBooks();
    },
    deleteBook: async (id) => {
      await store.remove(id).catch(() => setSaveState('error'));
      const list = await store.list().catch(() => []);
      setBooks(list);
      if (id === wb.id) {
        await open((list[0] && (await store.load(list[0].id).catch(() => null))) || { wb: newWorkbook() });
        refreshBooks();
      }
    },
    exportCsv,
    openFile,
    exportXlsx,
    openPrint: () => setPrinting(true),
    report,
    clearReport: () => setReport(null),
    busy,
    exportJson: () => download(`${wb.name}.cells.json`, JSON.stringify(wb, null, 2), 'application/json'),
    storeKind: store.kind,
    cloudConfigured: !!supabase,
    userEmail,
    signIn,
    signOut: () => void supabase?.auth.signOut(),
    authNotice,
    activeKey,
    programId,
    setProgramId,
    eqDepth,
    setEqDepth,
    eqLines,
    setEqLines,
    eqPlot,
    setEqPlot,
    chartId,
    setChartId,
    showCanvas,
    findings,
    semOn,
    setSemOn,
    markCells: setNtMark,
    lights,
    runAudit: () => setFindings(sortFindings([...auditWorkbook(wb, evaluation), ...auditData(wb, evaluation, unitResult)])),
    goTo,
    me,
    peers,
    collab,
    isOwner,
    members,
    invite: async (email) => {
      if (!supabase) return;
      await addMember(supabase, wb.id, email);
      setMembers(await listMembers(supabase, wb.id));
    },
    uninvite: async (email) => {
      if (!supabase) return;
      await removeMember(supabase, wb.id, email);
      setMembers(await listMembers(supabase, wb.id));
    },
  };

  /** A 3D view of the selected block (right click, Ctrl+K): its relief or one bar per cell. */
  const viewIn3d = (kind: 'table' | 'bars') => {
    const id = newId();
    const spec = starterView(kind, id, rectLabel(rect));
    edit({ type: 'view3d', sheetId: sheet.id, id, update: () => spec });
    showDock('vistas3d', id);
  };
  const openPanel = (id: ModeId) => {
    if (id === 'programas') return showDock('programas');
    setMode(id);
    setPanelOpen(true);
  };
  const commands = paletteOpen
    ? buildCommands({
        wb,
        sheetId: sheet.id,
        openPanel,
        setSheet: setSheetId,
        showCanvas: (sid, spec) => {
          const target = wb.sheets.find((x) => x.id === sid);
          if (!target) return;
          setSheetId(sid);
          saveCanvas(canvasEnv, target, { ...spec, closed: false });
          if (placeOf(spec) === 'panel') showDock('lienzos', spec.id);
        },
        newCanvas: () => showCanvas(starterCanvas(values, rect)),
        openExample: (build) => void build().then(panelProps.openExample),
        insertFunction: panelProps.insertFunction,
        undo: () => book.undo(),
        redo: () => book.redo(),
        newBook: () => void panelProps.newBook(),
        exportXlsx: () => void exportXlsx(),
        exportCsv,
        print: () => setPrinting(true),
        context: () => setContextOn(true),
        toggleNotation: () => setNotationOn(!notationOn),
        toggleTheme: () => setThemePref(theme === 'dark' ? 'light' : 'dark'),
        groups: sheet.layout?.groups ?? [],
        selection: rectLabel(rect),
        makeGroup: () => {
          const why = makeGroup(sheet, rect, edit);
          if (why) notify(why);
        },
        editGroup: (g) => {
          panelProps.selectRect(g.rect);
          setOpenGroup(g.id);
        },
        ungroup: (g) => ungroup(sheet, g.id, edit),
        makeSlider: () => {
          const s = sliderFor(sheet, activeKey);
          if (typeof s === 'string') return notify(s);
          edit({ type: 'slider', sheetId: sheet.id, key: activeKey, spec: s });
        },
        playSliders: sliders.playAll,
        cellSize: () => setSizing(true),
        recalc: () => setRecalcTick((t) => t + 1),
        toggleExact,
        exact: !!show.exact,
        toggleStep: () => {
          setStepIter(!stepIter);
          openPanel('datos');
        },
        view3d:
          rect.r1 > rect.r0 && rect.c1 > rect.c0
? viewIn3d : undefined,
        activeKey,
      })
    : [];
  const goToCell = (key: string, sheetName?: string) => {
    const target = sheetName ? wb.sheets.find((x) => x.name.toLowerCase() === sheetName.toLowerCase()) : sheet;
    if (!target) return null;
    const where = target === sheet ? key : `${target.name}!${key}`;
    return { id: `go:${where}`, group: 'Ir a' as const, title: `Ir a ${where}`, run: () => goTo(target.id, key) };
  };

  function goTo(sheetId: string, key: string) {
    const { r, c } = parseKey(key);
    setSheetId(sheetId);
    setSel({ anchor: { r, c }, focus: { r, c } });
  }

  const peerMarks = peers.flatMap((p) =>
    p.at && p.at.sheetId === sheet.id ? [{ key: toKey(p.at.r, p.at.c), name: p.name, color: p.color }] : [],
  );

  const m = MODES.find((x) => x.id === mode)!;
  const modeIndex = MODES.filter((x) => x.id !== 'programas').indexOf(m);
  const Panel = PANELS[mode];
  const appStyle = {
    '--mode': theme === 'light' ? m.inkLight : m.color,
    '--mode-strong': m.strong,
    '--mode-tint': theme === 'light' ? m.tintLight : m.tint,
    '--panel-w': `${panelW}px`,
  } as CSSProperties;

  const formulaValue = formulaDraft ?? activeRaw;
  // On a cell of a spilled matrix the formula bar shows, in grey, the formula that wrote it.
  const spillAnchor = activeRaw === '' ? spilled.get(activeKey) : evaluation.spills[sheet.id]?.[activeKey] ? activeKey : undefined;
  const spillArea = spillAnchor ? spillRect(spillAnchor, evaluation.spills[sheet.id][spillAnchor]) : null;
  const ghostFormula = spillAnchor && spillAnchor !== activeKey && formulaDraft === null ? sheet.cells[spillAnchor]?.raw : undefined;
  const typeInBar = (text: string) => {
    setFormulaDraft(text);
    draftRef.current = { text, key: activeKey, sheetId: sheet.id };
  };
  const barAssist = useFormulaAssist(barInput, ghostFormula ?? formulaValue, typeInBar);

  const dispFolded = (id: DisplayId, inWindow: boolean) => !inWindow && displays.prefs[id].collapsed;
  /** How a panel takes its room: all of its window, its share of the right column, or the height chosen under the sheet. */
  const dispStyle = (id: DisplayId, h: number | null, inWindow: boolean): CSSProperties | undefined =>
    inWindow ? { flex: '1 1 auto' } : dispFolded(id, inWindow) ? { flex: '0 0 auto' } : displays.prefs[id].place === 'right' ? { flex: '1 1 0' } : h ? { flex: `0 0 ${h}px` } : undefined;
  /** A large panel's contents: in the app (under or beside the sheet) or in a window of its own. */
  // A fixed cell whose sheet was deleted lets go.
  const eqFixedCell = eqFixed && wb.sheets.some((x) => x.id === eqFixed.sheetId) ? eqFixed : null;
  const displayBody = (id: DisplayId, inWindow: boolean) =>
    id === 'esquema' ? (
      <section className={`display equation${dispFolded('esquema', inWindow) ? ' disp-collapsed' : ''}${!inWindow && displays.prefs.esquema.place === 'right' ? ' disp-right' : ''}`} aria-label="Ecuación" style={dispStyle('esquema', eqH, inWindow)}>
        <div className="display-strip" ref={eqStripRef}>
          <span>
            Ecuación ·{' '}
            {eqFixedCell
              ? `${wb.sheets.find((x) => x.id === eqFixedCell.sheetId)?.name}!${eqFixedCell.key}`
              : `${sheet.name}!${eqRoots ? `${rectLabel(rect)} (${eqRoots.length} ${eqRoots.length === 1 ? 'fórmula' : 'fórmulas'})` : activeKey}`}
            {eqCrossings > 0 && ` · ${eqCrossings} cruce${eqCrossings === 1 ? '' : 's'} de flechas`}
          </span>
          <LevelBar
            wb={wb}
            evaluation={evaluation}
            sheetId={sheet.id}
            activeKey={activeKey}
            level={eqLevel}
            zoneId={eqZone}
            setLevel={(level, zone) => {
              setEqLevel(level);
              if (zone !== undefined) setEqZone(zone);
            }}
          />
          <NotationSwitch />
          <button
            type="button"
            className="pill"
            aria-pressed={!!eqFixedCell}
            title={
              eqFixedCell
                ? 'El esquema muestra siempre esta celda. Clic: vuelve a seguir la celda elegida en la hoja.'
                : `Deja el esquema en ${activeKey}, aunque elijas otras celdas o cambies de modo (útil con el esquema fijo en todos los modos)`
            }
            onClick={() => setEqFixed(eqFixedCell ? null : { sheetId: sheet.id, key: activeKey })}
          >
            {eqFixedCell ? `Fijado en ${eqFixedCell.key}` : 'Fijar celda'}
          </button>
          <span className="chart-tabs">
            <ZoomControl
              label="del esquema"
              value={eqZoom}
              onChange={setEqZoom}
              min={EQ_ZOOM.min}
              max={EQ_ZOOM.max}
              onFit={() => {
                const z = fitZoom();
                if (z) setEqZoom(clampZoom(z, EQ_ZOOM.min, EQ_ZOOM.max));
              }}
            />
            {eqMotor && eqLevel === 'celda' && (
              <span className="eq-piel" role="group" aria-label="Piel del esquema">
                {(['r2', 'r3'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="pill"
                    aria-pressed={eqPiel === p}
                    title={p === 'r2' ? 'R2 «Plano técnico»: tarjetas de líneas finas y cables rectos.' : 'R3 «Circuito»: tarjetas con bandas de color y cables curvos.'}
                    onClick={() => setEqPiel(p)}
                  >
                    {p.toUpperCase()}
                  </button>
                ))}
              </span>
            )}
            <StripMore narrow={eqNarrow} label="del esquema">
            <button
              type="button"
              className="pill"
              aria-pressed={eqMotor}
              title="Dibuja el esquema con la versión nueva del motor de esquemas (pieles R2 y R3, notación propia, proceso de cálculo, panel «Personalizar»). Apagado: el esquema de siempre."
              onClick={() => setEqMotor(!eqMotor)}
            >
              Esquema nuevo
            </button>
            <button
              type="button"
              className="pill"
              aria-pressed={eqSparksAll}
              title="Un gráfico chico junto a cada ecuación y cada dato. Apagado: solo los que elijas con clic derecho."
              onClick={() => setEqSparksAll(!eqSparksAll)}
            >
              Gráficos en todas
            </button>
            <button type="button" className="pill" aria-pressed={eqPlot} onClick={() => setEqPlot(!eqPlot)}>
              Gráfico grande
            </button>
            <ToSheetButton kind="diagram" title={`Esquema ${eqFixedCell?.key ?? activeKey}`} />
            {/* The three ways out, behind one button while the strip is wide (in the ⋯ menu they show as they are). */}
            <StripMore narrow={!eqNarrow} label="para exportar el esquema" button="Exportar">
            <button
              type="button"
              className="pill"
              title="Descarga el diagrama como imagen PNG, con la verificación de sus fórmulas arriba"
              onClick={() => void exportPicture(wb, evaluation, theme, undefined, 'png').catch((e) => notify((e as Error).message))}
            >
              PNG
            </button>
            <button
              type="button"
              className="pill"
              title="Descarga el diagrama como PDF (una página A4), con la verificación de sus fórmulas arriba"
              onClick={() => void exportPicture(wb, evaluation, theme, undefined, 'pdf').catch((e) => notify((e as Error).message))}
            >
              PDF
            </button>
            <button
              type="button"
              className="pill"
              title="Descarga el diagrama como SVG: un dibujo que se puede agrandar sin perder nitidez"
              onClick={() => void exportSvg(wb).catch((e) => notify((e as Error).message))}
            >
              SVG
            </button>
            <button
              type="button"
              className="pill"
              title="Descarga un PDF para imprimir con cada símbolo del esquema: qué es, en qué celda está y cuánto vale"
              onClick={() => void exportGlossary(wb, evaluation).catch((e) => notify((e as Error).message))}
            >
              Glosario
            </button>
            <button
              type="button"
              className="pill"
              title="Imprime solo el diagrama, en fondo blanco"
              onClick={(e) => {
                // On paper: only the diagram, in the light theme; from the window it is in (the app's, or one apart).
                const doc = e.currentTarget.ownerDocument;
                const win = doc.defaultView ?? window;
                const root = doc.documentElement;
                const was = root.dataset.theme;
                root.dataset.theme = 'light';
                doc.body.classList.add('printing-eq');
                const done = () => {
                  doc.body.classList.remove('printing-eq');
                  if (was) root.dataset.theme = was;
                  win.removeEventListener('afterprint', done);
                };
                win.addEventListener('afterprint', done);
                win.print();
                setTimeout(done, 60_000);
              }}
            >
              Imprimir
            </button>
            </StripMore>
            </StripMore>
          </span>
          <DisplayControls id="esquema" title="Esquema" displays={displays} inWindow={inWindow} />
        </div>
        <Suspense fallback={<p className="eq-loading">Cargando el esquema…</p>}>
          {eqLevel !== 'celda' ? (
            <LevelView
              wb={wb}
              evaluation={evaluation}
              level={eqLevel}
              sheetId={sheet.id}
              zoneId={eqZone}
              zoom={eqZoom}
              onOpen={(t) => {
                // Touching a card opens the level below: a sheet, a zone, or a block's first cell.
                if (t.level === 'hoja') setSheetId(t.sheetId);
                if (t.level === 'zona') {
                  setSheetId(t.sheetId);
                  setEqZone(t.zoneId);
                }
                if (t.level === 'celda') goTo(t.sheetId, t.key);
                setEqLevel(t.level);
              }}
            />
          ) : eqMotor ? (
            <MotorView
              wb={wb}
              evaluation={evaluation}
              root={eqFixedCell ?? { sheetId: sheet.id, key: activeKey }}
              roots={eqFixedCell ? undefined : eqRoots}
              depth={eqDepth}
              theme={theme}
              findings={findings}
              onSelect={(cell) => goTo(cell.sheetId, cell.key)}
              piel={eqPiel}
              onPiel={setEqPiel}
            />
          ) : (
          <EquationView
            wb={wb}
            evaluation={evaluation}
            root={eqFixedCell ?? { sheetId: sheet.id, key: activeKey }}
            roots={eqFixedCell ? undefined : eqRoots}
            depth={eqDepth}
            theme={theme}
            lines={eqLines}
            plot={eqPlot}
            setPlot={setEqPlot}
            sparksAll={eqSparksAll}
            charts={eqCharts}
            setCharts={setEqCharts}
            onLayout={onEqLayout}
            onSelect={(cell) => goTo(cell.sheetId, cell.key)}
            zoom={eqZoom}
            setZoom={setEqZoom}
          />
          )}
        </Suspense>
      </section>
    ) : (
      <section className={`display pg-display${dispFolded('programa', inWindow) ? ' disp-collapsed' : ''}`} aria-label="Programa" style={dispStyle('programa', pgH, inWindow)}>
        <div className="display-strip">
          <span>
            Programa{programId ? ` · ${wb.programs?.find((x) => x.id === programId)?.name ?? ''}` : ''}
          </span>
          <DisplayControls id="programa" title="Programa" displays={displays} inWindow={inWindow} />
        </div>
        <Suspense fallback={<p className="eq-loading">Cargando el editor…</p>}>
          <ProgramEditor
            wb={wb}
            program={wb.programs?.find((x) => x.id === programId)}
            edit={edit}
            theme={theme}
            lines={eqLines}
            toSheet={programToSheet}
            onCreate={() => {
              const prog = programFrom(PROGRAM_TEMPLATES.find((t) => t.id === 'collatz')!, wb.programs ?? []);
              edit({ type: 'program', id: prog.id, update: () => prog });
              setProgramId(prog.id);
              showDock('programas');
              openSection('programas', 'este-programa');
            }}
          />
        </Suspense>
      </section>
    );
  /** A panel under the sheet: the bar to drag that sets its height. */
  const displayResizer = (id: DisplayId) =>
    id === 'esquema' ? (
      <div
        className="split-resizer"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Alto del esquema"
        tabIndex={0}
        title="Arrastrá para repartir el alto entre la hoja y el esquema · doble clic: como estaba"
        onPointerDown={(e) => {
          const main = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
          let h = eqH ?? 0;
          dragSeparator(
            e,
            (_x, y) => {
              h = Math.round(Math.min(css(main.height) - 160, Math.max(140, css(main.bottom - y))));
              setEqH(h);
            },
            () => writePref('cells:eqH', h),
          );
        }}
        onDoubleClick={() => {
          setEqH(null);
          writePref('cells:eqH', null);
        }}
      />
    ) : (
      <div
        className="split-resizer"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Alto del editor de programas"
        tabIndex={0}
        title="Arrastrá para repartir el alto entre la hoja y el programa · doble clic: como estaba"
        onPointerDown={(e) => {
          const main = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
          let h = pgH ?? 0;
          dragSeparator(
            e,
            (_x, y) => {
              h = Math.round(Math.min(css(main.height) - 160, Math.max(200, css(main.bottom - y))));
              setPgH(h);
            },
            () => writePref('cells:pgH', h),
          );
        }}
        onDoubleClick={() => {
          setPgH(null);
          writePref('cells:pgH', null);
        }}
      />
    );
  const displaySlot = (id: DisplayId) => {
    const title = DISPLAYS.find((d) => d.id === id)!.title;
    if (displays.away[id])
      return (
        <section key={id} className="display disp-away" aria-label={title}>
          <div className="display-strip">
            <span>{title} · abierto en otra ventana</span>
            <button type="button" className="pill" onClick={() => displays.setAway(id, false)}>
              Traer de vuelta
            </button>
          </div>
        </section>
      );
    if (displays.prefs[id].place === 'right' && displays.prefs[id].collapsed)
      return (
        <button key={id} type="button" className="disp-side-tab" title={`Mostrar ${title}`} aria-label={`Mostrar ${title}`} onClick={() => displays.set(id, { collapsed: false })}>
          {title}
        </button>
      );
    return <Fragment key={id}>{displayBody(id, false)}</Fragment>;
  };
  // The program editor shows while the right dock is on Programas (or when pinned).
  const programsOn = dock.open && dock.tab === 'programas';
  const shownDisplays = DISPLAYS.filter((d) => displays.shown(d.id, d.id === 'programa' ? (programsOn ? 'programas' : '') : mode)).map((d) => d.id);
  const bottomDisplays = shownDisplays.filter((id) => displays.prefs[id].place === 'bottom');
  const sideDisplays = shownDisplays.filter((id) => displays.prefs[id].place === 'right');
  const sideOpen = sideDisplays.some((id) => !displays.prefs[id].collapsed || displays.away[id]);

  return (
    <PlaceImage.Provider value={placer}>
    <div className={`app${panelOpen ? '' : ' panel-hidden'}`} data-spacing={show.spacing} data-density={show.density ?? 'compacta'} style={appStyle}>
      <AppHeader
        fileName={wb.name}
        onRename={(name) => edit({ type: 'renameBook', name })}
        scale={{ pref: uiScalePref, now: uiScaleNow, set: setUiScalePref }}
        exact={{ on: !!show.exact, toggle: toggleExact }}
      />
      <div className="app-body">
      <Rail
        mode={mode}
        panelOpen={panelOpen}
        onMode={(id) => {
          // Clicking the open mode again hides the panel, to give the sheet more room.
          if (id === mode && panelOpen) return setPanelOpen(false);
          setMode(id);
          setPanelOpen(true);
        }}
      />

      <aside className="panel" aria-label={`Panel ${m.label}`}>
        <ModeHead index={modeIndex + 1} label={m.label} about={m.about} onCollapse={() => setPanelOpen(false)} />
        <FoldScope key={mode} scope={mode} accordion={show.accordion !== false}>
          <Panel {...panelProps} />
        </FoldScope>
      </aside>
      {panelOpen ? (
        <div
          className="panel-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Ancho del panel"
          aria-valuemin={PANEL_W.min}
          aria-valuemax={PANEL_W.max}
          aria-valuenow={panelW}
          tabIndex={0}
          title="Arrastrá para cambiar el ancho del panel · doble clic: ancho normal"
          onPointerDown={(e) => {
            const panel = (e.currentTarget.previousElementSibling as HTMLElement).getBoundingClientRect();
            let w = panelW;
            dragSeparator(
              e,
              (x) => {
                w = Math.round(Math.min(PANEL_W.max, Math.max(PANEL_W.min, css(x - panel.left))));
                setPanelW(w);
              },
              () => writePref('cells:panelW', w),
            );
          }}
          onDoubleClick={() => {
            setPanelW(PANEL_W.normal);
            writePref('cells:panelW', PANEL_W.normal);
          }}
          onKeyDown={(e) => {
            const d = e.key === 'ArrowLeft' ? -20 : e.key === 'ArrowRight' ? 20 : 0;
            if (!d) return;
            e.preventDefault();
            const w = Math.min(PANEL_W.max, Math.max(PANEL_W.min, panelW + d));
            setPanelW(w);
            writePref('cells:panelW', w);
          }}
        />
      ) : (
        <button type="button" className="panel-reopen" aria-label={`Mostrar el panel ${m.label}`} title={`Mostrar el panel ${m.label}`} onClick={() => setPanelOpen(true)}>
          ›
        </button>
      )}

      <main className="main">
        {show.toolbar && (
          <Toolbar
            sheet={sheet}
            rect={rect}
            edit={editSel}
            undo={() => book.undo()}
            redo={() => book.redo()}
            onHide={() => setShow({ ...show, toolbar: false })}
            painting={tools.painting}
            onPaint={tools.togglePainter}
            onAutoSum={tools.runAutoSum}
            contextOn={contextOn}
            onContext={() => setContextOn(!contextOn)}
            sliderOn={!!cellSlider(sheet.cells[activeKey])}
            onSlider={() => {
              if (!cellSlider(sheet.cells[activeKey])) {
                const s = sliderFor(sheet, activeKey);
                if (typeof s === 'string') return notify(s);
                edit({ type: 'slider', sheetId: sheet.id, key: activeKey, spec: s });
              }
              openPanel('explorar');
            }}
            onCellSize={() => setSizing(true)}
          />
        )}
        {tools.find && (
          <FindBar
            sheet={sheet}
            values={values}
            replace={tools.find.replace}
            goTo={(key) => {
              const p = parseKey(key);
              setSel({ anchor: p, focus: p });
            }}
            setCell={(key, raw) => edit({ type: 'setCell', sheetId: sheet.id, key, raw })}
            notify={notify}
            onClose={() => tools.setFind(null)}
            onHits={(hits, current) => setFindHits({ hits, current })}
          />
        )}
        <section className="display" aria-label="Barra de fórmula">
          <div className="formula">
            <NameBox
              sel={sel}
              rows={sheet.rows}
              cols={sheet.cols}
              names={wb.names}
              sheetName={sheet.name}
              select={(s, on) => {
                const target = on ? wb.sheets.find((x) => x.name.toLowerCase() === on.toLowerCase()) : null;
                if (target) setSheetId(target.id);
                setSel(s);
              }}
              defineName={(name, ref) => edit({ type: 'setName', name, ref })}
              notify={notify}
              done={focusGrid}
            />
            <button type="button" className="fx" aria-label="Insertar función (Mayús+F3)" title="Insertar función (Mayús+F3)" onClick={() => setInsertFn(true)}>
              fx
            </button>
            <input
              ref={barInput}
              aria-label={`Contenido de ${activeKey}`}
              value={editing ? cellDraft?.text ?? editing.initial : ghostFormula ?? formulaValue}
              className={ghostFormula ? 'spilled' : undefined}
              readOnly={!!activeLocked || studentLocked}
              title={
                activeLocked ? lockedText(activeLocked) : ghostFormula ? `Parte de la matriz que escribe ${spillAnchor}. Para cambiarla, editá ${spillAnchor}.` : undefined
              }
              placeholder="Escribí un valor o una fórmula que empiece con ="
              onFocus={() => {
                setBarFocused(true);
                if (ghostFormula) setFormulaDraft('');
              }}
              onChange={(e) => typeInBar(e.target.value)}
              onSelect={barAssist.onSelect}
              onBlur={() => {
                setBarFocused(false);
                saveDraft();
                setFormulaDraft(null);
              }}
              onKeyDown={(e) => {
                if (barAssist.onKeyDown(e)) return;
                // Enter saves, Escape drops the draft; either way the keyboard goes back to the sheet.
                if (e.key === 'Escape') draftRef.current = null;
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                  focusGrid();
                }
              }}
            />
            {barAssist.popup}
            <button
              type="button"
              className="nt-toggle"
              aria-pressed={notationOn}
              title="Mostrar la fórmula escrita como matemática (y al pasar el mouse por una celda)"
              onClick={() => {
                setNotationOn(!notationOn);
                setNtMark(null);
              }}
            >
              ∑ Notación
            </button>
            <button type="button" className="nt-toggle" title="Buscar acciones, funciones y ejemplos (Ctrl+K)" onClick={() => setPaletteOpen(true)}>
              ⌕ Buscar
            </button>
          </div>
          {notationOn && (
            <NotationBar
              wb={wb}
              computed={evaluation.values}
              spills={evaluation.spills}
              sheet={sheet}
              cellKey={activeKey}
              level={ntLevel}
              setLevel={setNtLevel}
              vars={ntVars}
              setVars={setNtVars}
              edit={edit}
              onHighlight={setNtMark}
              onBreaks={setNtBreaks}
              goTo={(key) => goTo(sheet.id, key)}
              units={unitResult}
            />
          )}
        </section>

        <div className="work">
          <div className="work-main">
            <section className="display" style={{ flex: 1 }} aria-label="Hoja">
              <div className="display-strip">
                <span>
                  {sheet.name}
                </span>
                {ex?.on && (
                  <span className="group-editing ex-banner" role="status">
                    Ejercicio · completá las {Object.keys(ex.answers).length} celdas amarillas
                    {exResult && <b>{exResult.right} de {exResult.total}</b>}
                    {!ex.instant && (
                      <button type="button" className="pill" onClick={() => setExChecked(true)}>
                        Comprobar
                      </button>
                    )}
                  </span>
                )}
                {editedGroup && (
                  <span className="group-editing" role="status">
                    ✎ Editando el grupo «{editedGroup.name}» ({rectLabel(editedGroup.rect)})
                    <button type="button" className="pill" onClick={() => setOpenGroup(null)} title="También con Esc, o eligiendo una celda fuera del grupo">
                      Cerrar grupo
                    </button>
                  </span>
                )}
                <span className="strip-right">
                  {ready ? <People me={me} peers={peers} /> : <span>Cargando…</span>}
                  <ZoomControl
                    label="de la hoja"
                    value={sheetZoom}
                    onChange={setSheetZoom}
                    min={SHEET_ZOOM.min}
                    max={SHEET_ZOOM.max}
                    onFit={() => gridZoom.current?.fitSelection()}
                    fitLabel="Ajustar a la selección"
                    fitInMenu
                  />
                </span>
              </div>
              <SheetCanvases env={canvasEnv}>
              <Grid
                zoom={sheetZoom}
                setZoom={setSheetZoom}
                zoomApi={gridZoom}
                openGroup={openGroup}
                exercise={exMarks}
                units={sheetUnits}
                sliders={sliders.shown(sheet.id)}
                sheet={sheet}
                values={values}
                sel={sel}
                editing={editing}
                show={show}
                theme={theme}
                actions={actions}
                approx={approx}
                calcNotes={calcNotes}
                cond={evaluation.cond?.[sheet.id]}
                outside={outside}
                selMode={selMode}
                setSelMode={setSelMode}
                peers={peerMarks}
                baseFont={show.cellFont ? { name: show.cellFont, size: wb.defaultFont?.size ?? 11 } : wb.defaultFont}
                onCopy={onCopy}
                onPaste={onPaste}
                marks={ntMark && ntMark.sheetId === sheet.id ? new Set(ntMark.keys) : undefined}
                breaks={notationOn && ntBreaks.length ? new Set(ntBreaks) : undefined}
                context={context?.marks}
                lights={lights}
                pivots={pivots}
                onHoverCell={notationOn ? onHoverCell : undefined}
                spill={spillArea}
                matrices={matrices}
                frames={frames}
                onEditText={(text, pointFrom) => setCellDraft({ text, pointFrom })}
                fillMenu={fillMenu}
                quickSum={selStats}
                overlay={images.length ? (geo) => (
                  <SheetImages images={images} geo={geo} refresh={placer.refresh} change={(id, fn) => edit({ type: 'image', sheetId: sheet.id, id, update: (cur) => (cur ? fn(cur) : null) })} />
                ) : undefined}
              />
              </SheetCanvases>
              {notationOn && <CellMathTip wb={wb} computed={evaluation.values} spills={evaluation.spills} sheet={sheet} hover={hoverCell} level={ntLevel} vars={ntVars} />}
            </section>
            {bottomDisplays.map((id) => (
              <Fragment key={id}>
                {!displays.away[id] && !displays.prefs[id].collapsed && displayResizer(id)}
                {displaySlot(id)}
              </Fragment>
            ))}
          </div>
          {sideDisplays.length > 0 && sideOpen && (
            <div
              className="split-resizer-v"
              role="separator"
              aria-orientation="vertical"
              aria-label="Ancho de los paneles de la derecha"
              tabIndex={0}
              title="Arrastrá para repartir el ancho entre la hoja y el panel · doble clic: como estaba"
              onPointerDown={(e) => {
                const right = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().right;
                let w = displays.sideW;
                dragSeparator(
                  e,
                  (x) => {
                    w = Math.round(Math.min(SIDE_W.max, Math.max(SIDE_W.min, css(right - x))));
                    displays.setSideW(w, false);
                  },
                  () => displays.setSideW(w),
                );
              }}
              onDoubleClick={() => displays.setSideW(SIDE_W.normal)}
              onKeyDown={(e) => {
                const d = e.key === 'ArrowLeft' ? 40 : e.key === 'ArrowRight' ? -40 : 0;
                if (!d) return;
                e.preventDefault();
                displays.setSideW(Math.min(SIDE_W.max, Math.max(SIDE_W.min, displays.sideW + d)));
              }}
            />
          )}
          {sideDisplays.length > 0 && (
            <div className={`work-side${sideOpen ? '' : ' work-side-folded'}`} style={sideOpen ? { flexBasis: displays.sideW } : undefined}>
              {sideDisplays.map((id) => displaySlot(id))}
            </div>
          )}
        </div>
        {DISPLAYS.filter((d) => displays.away[d.id]).map((d) => (
          <PopoutWindow
            key={d.id}
            name={d.id}
            title={d.title}
            onClose={() => displays.setAway(d.id, false)}
            onBlocked={() => {
              displays.setAway(d.id, false);
              notify('El navegador no dejó abrir otra ventana. Permití las ventanas emergentes para esta página y probá de nuevo.');
            }}
          >
            {displayBody(d.id, true)}
          </PopoutWindow>
        ))}

        {context && <ContextStrip ctx={context} go={(key) => goTo(sheet.id, key)} close={() => setContextOn(false)} />}
        <div className="tabs">
          {/* The sheets scroll sideways when there are many: the bar never takes a second line (that made the sheet jump). */}
          <div className="sheet-tabs">
          {wb.sheets.map((s) =>
            renaming === s.id ? (
              <input
                key={s.id}
                className="tab-input"
                autoFocus
                defaultValue={s.name}
                aria-label="Nombre de la hoja"
                onBlur={(e) => {
                  // After the press is released: the tabs change size when the box goes, and the tab pressed must still get its click.
                  const name = e.target.value;
                  afterRelease(() => {
                    edit({ type: 'renameSheet', sheetId: s.id, name });
                    setRenaming(null);
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  if (e.key === 'Escape') setRenaming(null);
                }}
              />
            ) : (
              <button
                key={s.id}
                type="button"
                className="tab"
                aria-current={s.id === sheet.id ? 'page' : undefined}
                title="Doble clic para renombrar"
                onClick={() => setSheetId(s.id)}
                onDoubleClick={() => setRenaming(s.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (wb.sheets.length > 1) setDeletingSheet(s.id);
                }}
              >
                {s.name}
              </button>
            ),
          )}
          <button type="button" className="tab" aria-label="Nueva hoja" onClick={() => edit({ type: 'addSheet' })}>
            +
          </button>
          </div>
          {deletingSheet && (
            <span className="row" role="alert">
              <span style={{ fontSize: 13 }}>¿Borrar la hoja «{wb.sheets.find((x) => x.id === deletingSheet)?.name}»?</span>
              <button type="button" className="pill danger" onClick={() => { edit({ type: 'deleteSheet', sheetId: deletingSheet }); setDeletingSheet(null); }}>
                Borrar
              </button>
              <button type="button" className="pill" onClick={() => setDeletingSheet(null)}>
                No
              </button>
            </span>
          )}
          {selMode && (
            <span className="sel-mode" role="status">
              {selMode === 'extend' ? 'Extender selección (F8)' : 'Agregar a la selección (Mayús+F8)'} · Esc para salir
            </span>
          )}
          {selStats && (
            <span className="sel-stats" aria-label="Totales de la selección">
              {/* With little room the less used totals go first (Mín, Máx, then Recuento and Promedio), never to a second line. */}
              <span>Suma <b>{shownNumber(selStats.sum, (x) => statFmt.format(x))}</b></span>
              <span className="st-mid">Promedio <b>{shownNumber(selStats.avg, (x) => statFmt.format(x))}</b></span>
              <span className="st-minor">Mín <b>{shownNumber(selStats.min, (x) => statFmt.format(x))}</b></span>
              <span className="st-minor">Máx <b>{shownNumber(selStats.max, (x) => statFmt.format(x))}</b></span>
              <span className="st-mid">Recuento <b>{selStats.count}</b></span>
            </span>
          )}
          {supabase && (
            <button
              type="button"
              className={`account-badge${userEmail ? ' on' : ''}`}
              title={userEmail ? `Conectado con ${userEmail} (email confirmado). Tocá para ver la cuenta.` : 'Sin conectar: tocá para entrar con tu email.'}
              onClick={() => {
                setMode('compartir');
                setPanelOpen(true);
              }}
            >
              <span className="dot" aria-hidden="true" />
              {userEmail ? (
                <>
                  <span className="account-email">{userEmail}</span>
                  <span className="account-check" aria-label="email confirmado">✓</span>
                </>
              ) : (
                'Sin conectar'
              )}
            </button>
          )}
          {evaluation.iteration && <IterationStatus report={evaluation.iteration} running={iterating} step={stepIter ? sweepCount : null} recalc={() => setRecalcTick((t) => t + 1)} />}
          {calcNotes[activeKey] && (
            <span className="calc-note-bar" role="note" title={calcNotes[activeKey]}>
              ⚠ {activeKey}: {calcNotes[activeKey].split('\n')[0]}
            </span>
          )}
          <span className="status" role="status">
            {saveState === 'saving' ? 'Guardando…' : saveState === 'error' ? 'No se pudo guardar' : store.kind === 'cloud' ? 'Guardado en la nube' : store.kind === 'shared' ? 'Guardado en la página' : 'Guardado en este navegador'}
          </span>
          <VersionBadge />
        </div>
      </main>
      <SheetDock
        env={canvasEnv}
        values={values}
        cond={evaluation.cond?.[sheet.id]}
        dark={theme === 'dark'}
        state={dock}
        setState={setDock}
        programCount={wb.programs?.length ?? 0}
        programs={() => (
          <FoldScope scope="programas" accordion={show.accordion !== false}>
            <ProgramsPanel {...panelProps} />
          </FoldScope>
        )}
        editChart={(id) => {
          setChartId(id);
          openSection('graficos', CHART_EDIT_CARD);
          setMode('graficos');
          setPanelOpen(true);
        }}
      />
      </div>
      <Notices />
      {printing && (
        <Suspense fallback={null}>
          <PrintDialog wb={wb} sheet={sheet} values={evaluation.values} rect={rect} edit={edit} onClose={() => setPrinting(false)} />
        </Suspense>
      )}
      {insertFn && (
        <InsertFunction
          wb={wb}
          sheet={sheet}
          activeKey={activeKey}
          selection={rect.r0 === rect.r1 && rect.c0 === rect.c1 ? '' : rectLabel(rect)}
          onClose={() => setInsertFn(false)}
          onInsert={(raw) => {
            setInsertFn(false);
            edit({ type: 'setCell', sheetId: sheet.id, key: activeKey, raw });
          }}
        />
      )}
      {sizing && <CellSizeDialog sheet={sheet} rect={rect} base={{ w: DEFAULT_COL_W, h: show.compact ? 22 : 28 }} edit={edit} onClose={() => {
            setSizing(false);
            focusGrid();
          }} />}
      {cellMenu && (
        <CellMenu
          {...cellMenu}
          sheet={sheet}
          rect={rect}
          edit={editSel}
          onClose={() => setCellMenu(null)}
          copy={(cut) => {
            const text = onCopy(cut);
            navigator.clipboard?.writeText(text).catch(() => notify('El navegador no dejó copiar desde el menú: usá Ctrl+C.'));
          }}
          paste={() => {
            if (!navigator.clipboard?.readText) return notify('El navegador no deja pegar desde el menú: usá Ctrl+V.');
            navigator.clipboard.readText().then(onPaste, () => notify('El navegador no dejó pegar desde el menú: usá Ctrl+V.'));
          }}
          clear={() => editSel({ type: 'clear', sheetId: sheet.id, rect })}
          pasteSpecial={tools.pasteSpecial}
          group={() => {
            const why = makeGroup(sheet, rect, edit);
            if (why) notify(why);
          }}
          format={() => {
            setMode('formato');
            setPanelOpen(true);
          }}
          insertFunction={() => setInsertFn(true)}
          cellSize={() => {
            setCellMenu(null);
            setSizing(true);
          }}
          view3d={viewIn3d}
          addMode={selMode === 'add'}
          toggleAddMode={() => setSelMode((m) => (m === 'add' ? null : 'add'))}
          cleanData={() => {
            setMode('datos');
            setPanelOpen(true);
          }}
          slider={
            rect.r0 !== rect.r1 || rect.c0 !== rect.c1 || (sheet.cells[activeKey]?.raw.startsWith('=') && !cellSlider(sheet.cells[activeKey]))
              ? null
              : !cellSlider(sheet.cells[activeKey])
                ? 'none'
                : sliders.playingIds.includes(`${sheet.id}!${activeKey}`)
                  ? 'playing'
                  : 'stopped'
          }
          onSlider={(action) => {
            if (action === 'toggle') return sliders.toggle(`${sheet.id}!${activeKey}`);
            if (action === 'remove') return edit({ type: 'slider', sheetId: sheet.id, key: activeKey, spec: null });
            const s = sliderFor(sheet, activeKey);
            if (typeof s === 'string') return notify(s);
            edit({ type: 'slider', sheetId: sheet.id, key: activeKey, spec: s });
          }}
        />
      )}
      {groupMenu && (
        <ContextMenu x={groupMenu.x} y={groupMenu.y} onClose={() => setGroupMenu(null)}>
          <button
            type="button"
            onClick={() => {
              setOpenGroup(groupMenu.group.id);
              // Straight into the cell double-clicked.
              setEditing({ initial: activeRaw });
            }}
          >
            ✎ Editar grupo «{groupMenu.group.name}»
          </button>
          <button
            type="button"
            onClick={() => {
              const g = groupMenu.group.rect;
              setSel({ anchor: { r: g.r0, c: g.c0 }, focus: { r: g.r1, c: g.c1 } });
            }}
          >
            Seleccionar el grupo ({rectLabel(groupMenu.group.rect)})
          </button>
          <button type="button" onClick={() => ungroup(sheet, groupMenu.group.id, edit)}>
            Desagrupar
          </button>
        </ContextMenu>
      )}
      {welcome && (
        <Welcome
          onFile={(file) => void openFile(file)}
          onChoose={(choice: WelcomeChoice) => {
            writePref('cells:welcomed', true);
            setWelcome(false);
            if (choice === 'example' || choice === 'file') {
              setMode(choice === 'example' ? 'guia' : 'archivo');
              setPanelOpen(true);
            }
          }}
        />
      )}
      {paletteOpen && <CommandPalette commands={commands} goToCell={goToCell} onClose={() => setPaletteOpen(false)} />}
    </div>
    </PlaceImage.Provider>
  );
}
