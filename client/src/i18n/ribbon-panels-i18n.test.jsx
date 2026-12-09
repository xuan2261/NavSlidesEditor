import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import EditorInspector from '../components/editor/editor-inspector'
import AnimationsTabContent from '../components/ribbon/ribbon-element-animation-effect-controls-tab-content'
import DesignTabContent from '../components/ribbon/design-tab-content'
import FileDropdown from '../components/ribbon/ribbon-file-dropdown-menu'
import HomeTabContent from '../components/ribbon/home-tab-content'
import InsertTabContent from '../components/ribbon/ribbon-insert-tab-element-galleries-panel'
import TransitionsTabContent from '../components/ribbon/transitions-tab-content'
import ViewTabContent from '../components/ribbon/ribbon-view-mode-controls-content'
import { useUIStore } from '../stores/ui-store'
import { translateUi } from './ui-locale'

const noop = () => {}
const noops = (s) => Object.fromEntries(s.split(',').map((k) => [k, noop]))
const setLocale = (l) => act(() => useUIStore.getState().setUiLocale(l))
const tEn = (k, v) => translateUi('en', k, v)
const tVi = (k, v) => translateUi('vi', k, v)
const role = (r, name) => screen.getByRole(r, { name })
const aria = (id) => screen.getByTestId(id).getAttribute('aria-label')
const hasId = (id, k, fn = tVi) => expect(screen.getByTestId(id).textContent).toContain(fn(k))
const lbl = (k, fn = tVi) => screen.getByLabelText(fn(k))
const txt = (k, fn = tVi) => screen.getByText(fn(k))
const item = (root, k, fn = tVi) => within(root).getByRole('menuitem', { name: fn(k) })
const popupEl = (slug) => document.body.querySelector(`[data-ribbon-popup="${slug}"]`)
const secs = (c) => [...c.querySelectorAll('[data-ribbon-section-label]')].map((e) => e.textContent)
const hasSecs = (c, ns, csv, fn = tVi) =>
  expect(secs(c)).toEqual(csv.split(',').map((s) => fn(`ribbon.${ns}.sections.${s}`)))
const reset = () => {
  cleanup()
  localStorage.clear()
  document.documentElement.lang = 'en'
  setLocale('en')
}

beforeEach(reset)
afterEach(reset)

describe('Inner ribbon panels and inspector i18n', () => {
  it('switches FileDropdown and PptxFidelityPanel with invariant testids and slug', () => {
    const fid = {
      fidelity: { status: 'original-only', editabilityTier: 'original-only' },
      exports: { original: { available: true } },
      officeCli: { available: false, guidance: 'CLI off' },
    }
    const acts = noops('downloadOriginal')
    render(<FileDropdown pptxFidelity={fid} pptxActions={acts} pptxConflict={{ status: 409 }} />)
    fireEvent.mouseDown(screen.getByTestId('ribbon-file-menu-trigger'))
    const menu = screen.getByRole('menu')
    expect(aria('ribbon-file-menu-trigger')).toBe(tEn('ribbon.file.fileMenu'))
    expect(menu.dataset.ribbonPopup).toBe('file-menu')
    expect(item(menu, 'ribbon.file.openProject', tEn)).toBeTruthy()
    expect(aria('pptx-fidelity-panel')).toBe(tEn('ribbon.file.fidelity.panelLabel'))

    setLocale('vi')
    expect(aria('ribbon-file-menu-trigger')).toBe(tVi('ribbon.file.fileMenu'))
    expect(menu.dataset.ribbonPopup).toBe('file-menu')
    expect(item(menu, 'ribbon.file.openProject')).toBeTruthy()
    hasId('ribbon-file-export-pptx', 'ribbon.file.exportPptx')
    hasId('ribbon-file-export-html', 'ribbon.file.exportHtml')
    expect(aria('pptx-fidelity-panel')).toBe(tVi('ribbon.file.fidelity.panelLabel'))
    expect(role('button', tVi('ribbon.file.fidelity.downloadOriginal'))).toBeTruthy()
    const conflictText = tVi('ribbon.file.fidelity.revisionConflict')
    expect(screen.getByRole('alert').textContent).toContain(conflictText)

    setLocale('en')
    expect(item(menu, 'ribbon.file.versionHistory', tEn)).toBeTruthy()
  })

  it('switches HomeTabContent sections, clipboard, edit hint, and canvas controls', () => {
    const { container } = render(<HomeTabContent selectedCount={1} />)
    hasSecs(container, 'home', 'clipboard,text,canvas,arrange', tEn)
    expect(lbl('ribbon.home.clipboard.paste', tEn)).toBeTruthy()
    expect(txt('ribbon.home.editHint', tEn)).toBeTruthy()

    setLocale('vi')
    hasSecs(container, 'home', 'clipboard,text,canvas,arrange')
    expect(lbl('ribbon.home.clipboard.paste')).toBeTruthy()
    expect(txt('ribbon.home.editHint')).toBeTruthy()
    const guides = tVi('ribbon.home.canvas.toggleSmartGuides')
    expect(aria('canvas-controls-toggle-smart-guides')).toBe(guides)

    setLocale('en')
    expect(lbl('ribbon.home.clipboard.paste', tEn)).toBeTruthy()
  })

  it('switches InsertTabContent labels while keeping testids and advanced popup slug invariant', () => {
    const { container } = render(
      <InsertTabContent pluginTypes={[]} onInsertEducationPreset={noop} />
    )
    expect(aria('ribbon-insert-text')).toBe(tEn('ribbon.insert.buttons.addText'))

    setLocale('vi')
    expect(secs(container)).toContain(tVi('ribbon.insert.sections.education'))
    expect(secs(container)).toContain(tVi('ribbon.insert.sections.advanced'))
    expect(aria('ribbon-insert-text')).toBe(tVi('ribbon.insert.buttons.addText'))
    hasId('ribbon-insert-text', 'ribbon.insert.buttons.textBox')
    expect(aria('ribbon-insert-shape')).toBe(tVi('ribbon.insert.buttons.insertShape'))
    expect(aria('ribbon-insert-game')).toBe(tVi('ribbon.insert.buttons.moreAdvanced'))

    fireEvent.mouseDown(screen.getByTestId('ribbon-insert-game'))
    const popup = popupEl('More advanced insert options')
    expect(popup).toBeTruthy()
    expect(item(popup, 'ribbon.insert.buttons.gamesMenuItem')).toBeTruthy()
    expect(item(popup, 'catalogs.visualPresets.neural-net')).toBeTruthy()

    setLocale('en')
    hasId('ribbon-insert-text', 'ribbon.insert.buttons.textBox', tEn)
  })

  it('switches DesignTabContent sections, theme gallery, footer, and size controls', () => {
    const pres = { theme: 'black', resolution: { width: 960, height: 540 }, showFooter: false }
    const bgSlide = { background: { type: 'color', color: '#1e1e2e' } }
    const { container } = render(<DesignTabContent presentation={pres} slide={bgSlide} />)
    expect(secs(container)).toContain(tEn('ribbon.design.sections.slideSize'))

    setLocale('vi')
    hasSecs(container, 'design', 'themes,layouts,background,slideSize,footer,navigation')
    const footerBtn = lbl('ribbon.design.footer.toggleFooter')
    expect(footerBtn.textContent).toContain(tVi('ribbon.design.footer.footerOff'))
    expect(txt('ribbon.design.sizePresets.wide')).toBeTruthy()
    fireEvent.mouseDown(lbl('ribbon.design.themeGallery.changeTheme'))
    const popup = popupEl('theme-gallery')
    expect(within(popup).getByText(tVi('ribbon.design.themeGallery.title'))).toBeTruthy()
    const applyAll = tVi('ribbon.design.themeGallery.applyToAllAria')
    expect(within(popup).getByLabelText(applyAll)).toBeTruthy()

    setLocale('en')
    expect(lbl('ribbon.design.footer.toggleFooter', tEn)).toBeTruthy()
  })

  it('switches TransitionsTabContent and AnimationsTabContent labels cleanly', () => {
    const pres = { transition: 'slide', transitionSpeed: 'default', autoSlide: 0 }
    const fade = { transition: 'fade' }
    const tr = render(
      <TransitionsTabContent presentation={pres} slide={fade} onUpdateSlide={noop} />
    )
    expect(lbl('ribbon.transitions.controls.changeTransition', tEn)).toBeTruthy()
    setLocale('vi')
    expect(secs(tr.container)).toContain(tVi('ribbon.transitions.sections.transition'))
    expect(secs(tr.container)).toContain(tVi('ribbon.transitions.sections.autoAdvance'))
    expect(lbl('ribbon.transitions.controls.changeTransition')).toBeTruthy()
    const fast = tVi('ribbon.transitions.speeds.fast')
    expect(
      screen.getByLabelText(tVi('ribbon.transitions.controls.setSpeedAria', { label: fast }))
    ).toBeTruthy()
    tr.unmount()

    setLocale('en')
    const el = { id: 'e1', type: 'text', fragment: true, fragmentAnimation: 'fade-in' }
    const an = render(<AnimationsTabContent selectedElement={el} />)
    expect(txt('ribbon.animations.types.fade-in', tEn)).toBeTruthy()
    setLocale('vi')
    hasSecs(an.container, 'animations', 'animation,order,preview')
    expect(lbl('ribbon.animations.controls.toggleAnimation')).toBeTruthy()
    expect(txt('common.on')).toBeTruthy()
    expect(txt('ribbon.animations.types.fade-in')).toBeTruthy()
    setLocale('en')
    expect(txt('ribbon.animations.types.fade-in', tEn)).toBeTruthy()
  })

  it('switches ViewTabContent and EditorInspector while preserving view testid', () => {
    const view = render(<ViewTabContent />)
    expect(aria('view-toggle-selection-pane')).toBe(tEn('ribbon.view.window.togglePropertiesPanel'))
    setLocale('vi')
    hasSecs(view.container, 'view', 'show,tools,window')
    expect(lbl('ribbon.view.tools.findReplace')).toBeTruthy()
    expect(aria('view-toggle-selection-pane')).toBe(tVi('ribbon.view.window.togglePropertiesPanel'))
    view.unmount()

    const base = {
      showDesignIdeas: false,
      activeSlide: { id: 's1', elements: [] },
      presentation: { theme: 'black' },
    }
    const ctx = {
      ...base,
      selectedElementIds: [],
      isTemplate: false,
      ...noops('setRightPanelOpen,setShowDesignIdeas,setPresentation'),
    }
    const { rerender } = render(<EditorInspector visible c={ctx} />)
    expect(lbl('ribbon.view.inspector.label')).toBeTruthy()
    expect(role('button', tVi('ribbon.view.inspector.designIdeasTab'))).toBeTruthy()
    rerender(<EditorInspector visible c={{ ...ctx, showDesignIdeas: true }} />)
    expect(role('complementary', tVi('ribbon.view.designIdeas.panelLabel'))).toBeTruthy()
    setLocale('en')
    expect(role('complementary', tEn('ribbon.view.designIdeas.panelLabel'))).toBeTruthy()
  })
})
