import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { computeAccessibleName } from 'dom-accessibility-api'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import BlockLibraryDialog from '../components/education/block-library-dialog'
import CommonElementControls from '../components/properties/common-element-controls'
import PropertiesPanel from '../components/PropertiesPanel'
import SelectionPane from '../components/SelectionPane'
import SlidePanel from '../components/SlidePanel'
import { CreatePresentationModal } from '../pages/home/create-presentation-modal'
import { MyTemplatesView } from '../pages/home/my-templates-view'
import { PresentationsView } from '../pages/home/presentations-view'
import { TrashView } from '../pages/home/trash-view'
import { useUIStore } from '../stores/ui-store'
import { translateUi } from './ui-locale'

const noop = () => {}
const noops = (s) => Object.fromEntries(s.split(',').map((k) => [k, noop]))
const setLocale = (l) => act(() => useUIStore.getState().setUiLocale(l))
const tEn = (k, v) => translateUi('en', k, v)
const tVi = (k, v) => translateUi('vi', k, v)
const role = (r, name) => screen.getByRole(r, { name })
const aria = (id) => screen.getByTestId(id).getAttribute('aria-label')
const hasAria = (id, k, fn = tVi) => expect(aria(id)).toBe(fn(k))
const hasId = (id, k) => expect(screen.getByTestId(id).textContent).toContain(tVi(k))
const txt = (k, fn = tVi) => screen.getByText(fn(k))
const lbl = (k) => screen.getByLabelText(tVi(k))
const viTxt = (csv) => csv.split(',').forEach((k) => expect(txt(k)).toBeTruthy())
const viRole = (r, k, v) => expect(role(r, tVi(k, v))).toBeTruthy()
const item = (root, k) => within(root).getByRole('menuitem', { name: tVi(k) })
const box = { x: 10, y: 20, width: 200, height: 100 }
const expectNamed = (root) => {
  const q = 'button, input, select, textarea, [role="radio"], [role="tab"]'
  const bad = [...root.querySelectorAll(q)].filter((el) => !computeAccessibleName(el).trim())
  expect(bad.map((el) => el.outerHTML)).toEqual([])
}
const reset = () => {
  cleanup()
  localStorage.clear()
  document.documentElement.lang = 'en'
  setLocale('en')
}

beforeEach(reset)
afterEach(reset)

describe('Panels and modals i18n', () => {
  it('switches SlidePanel labels and context menu while keeping testids and accessible names', () => {
    const slides = ['s1', 's2'].map((id) => ({ id, elements: [] }))
    const fns = noops('onSelect,onAdd,onDelete,onDuplicate,onMove,onAddFromTemplate')
    const p = { slides, currentIndex: 0, resolution: { width: 960, height: 540 }, ...fns }
    const { container } = render(<SlidePanel {...p} />)
    expect(role('navigation', tEn('slidePanel.slides'))).toBeTruthy()
    expect(role('button', tEn('slidePanel.addSlide'))).toBeTruthy()

    setLocale('vi')
    expect(screen.getAllByTestId('slide-panel-item')).toHaveLength(2)
    viRole('navigation', 'slidePanel.slides')
    viRole('button', 'slidePanel.addSlide')
    viRole('button', 'slidePanel.insertTemplate')
    viRole('button', 'slidePanel.item.selectSlide', { num: 1 })
    const [firstSlide] = screen.getAllByTestId('slide-panel-item')
    fireEvent.contextMenu(firstSlide, { clientX: 10, clientY: 20 })
    const menu = role('menu', tVi('slidePanel.actionsLabel'))
    expect(item(menu, 'slidePanel.menu.duplicate')).toBeTruthy()
    expect(item(menu, 'slidePanel.menu.delete')).toBeTruthy()
    expectNamed(container)

    setLocale('en')
    expect(role('button', tEn('slidePanel.addSlide'))).toBeTruthy()
  })

  it('switches PropertiesPanel across empty, element, footer, and speaker notes states', () => {
    const empty = render(<PropertiesPanel slide={null} />)
    expect(role('complementary', tEn('properties.panelLabel'))).toBeTruthy()
    expect(txt('properties.noSlideSelected', tEn)).toBeTruthy()
    setLocale('vi')
    viRole('complementary', 'properties.panelLabel')
    expect(txt('properties.noSlideSelected')).toBeTruthy()
    empty.unmount()

    setLocale('en')
    const shape = { id: 'el-1', type: 'shape', shape: 'rect', ...box }
    const pres = {
      showFooter: true,
      showPageNumbers: true,
      footerMode: 'sequence',
      sequenceSections: ['Intro'],
    }
    const fns = noops(
      'onUpdateSlide,onUpdateElement,onUpdatePresentation,onBringForward,onSendBackward,onDeleteElement'
    )
    const slide = { id: 's1', elements: [shape], notes: '', activeSection: 0 }
    const pp = {
      slide,
      selectedElement: shape,
      selectedElementIds: ['el-1'],
      presentation: pres,
      ...fns,
    }
    const { container } = render(<PropertiesPanel {...pp} />)
    expect(screen.getByPlaceholderText(tEn('properties.notes.placeholder'))).toBeTruthy()

    setLocale('vi')
    viTxt('properties.selectionPane,properties.element,properties.action,properties.slideFooter')
    viTxt('properties.footer.showPageNumber,properties.footer.footerStyle,properties.speakerNotes')
    expect(lbl('properties.notes.ariaLabel')).toBeTruthy()
    expect(screen.getByPlaceholderText(tVi('properties.notes.placeholder'))).toBeTruthy()
    expectNamed(container)

    setLocale('en')
    expect(txt('properties.speakerNotes', tEn)).toBeTruthy()
  })

  it('switches SelectionPane and CommonElementControls while keeping control names non-empty', () => {
    const emptyFns = noops('onSelect,onToggleVisibility,onToggleLock')
    const empty = render(<SelectionPane elements={[]} selectedIds={[]} {...emptyFns} />)
    setLocale('vi')
    viRole('list', 'properties.selectionPaneUi.slideLayers')
    expect(txt('properties.selectionPaneUi.empty')).toBeTruthy()
    empty.unmount()

    setLocale('en')
    const el1 = { id: 'e1', type: 'image', name: 'Hero' }
    const el2 = { id: 'e2', type: 'text', name: 'Title', locked: true, fragment: true, ...box }
    const paneFns = noops('onSelect,onToggleVisibility,onToggleLock,onRename,onReorder')
    const pane = render(<SelectionPane elements={[el1, el2]} selectedIds={['e1']} {...paneFns} />)
    setLocale('vi')
    hasAria('selection-pane-toggle-visibility-e1', 'properties.selectionPaneUi.hideElement')
    hasAria('selection-pane-toggle-lock-e2', 'properties.selectionPaneUi.unlockElement')
    expectNamed(pane.container)
    pane.unmount()

    setLocale('en')
    const commonFns = noops('onUpdate,onBringForward,onSendBackward,onDelete')
    const cp = { element: el2, elements: [el2], selectedElementIds: ['e2'], ...commonFns }
    const common = render(<CommonElementControls {...cp} />)
    hasAria('prop-x', 'properties.common.horizontalPosition', tEn)
    setLocale('vi')
    hasAria('prop-x', 'properties.common.horizontalPosition')
    viTxt(
      'properties.common.lockElement,properties.common.fragmentAnimate,properties.common.dropShadow'
    )
    hasId('prop-layer-forward', 'properties.common.forward')
    hasId('prop-delete', 'properties.common.deleteElement')
    expectNamed(common.container)
  })

  it('switches CreatePresentationModal and inherits uiLocale in BlockLibraryDialog', () => {
    const form = { title: '', templateId: null, theme: 'black', transition: 'slide' }
    const fns = noops('onFormChange,onSubmit,onClose')
    const modal = render(
      <CreatePresentationModal creating={false} form={form} allTemplates={[]} {...fns} />
    )
    expect(role('heading', tEn('home.createModal.title'))).toBeTruthy()

    setLocale('vi')
    viRole('heading', 'home.createModal.title')
    viRole('button', 'home.createModal.blank')
    viRole('button', 'home.createModal.create')
    viRole('button', 'home.createModal.cancel')
    for (const k of ['titleLabel', 'theme', 'transition'])
      expect(lbl(`home.createModal.${k}`)).toBeTruthy()
    expect(screen.getByPlaceholderText(tVi('home.createModal.titlePlaceholder'))).toBeTruthy()
    expect(txt('home.createModal.startFrom')).toBeTruthy()
    expectNamed(modal.container)
    modal.unmount()

    const lib = render(<BlockLibraryDialog onInsert={noop} onClose={noop} />)
    expect(role('heading', 'Thư viện giáo dục')).toBeTruthy()
    expect(role('searchbox', 'Tìm kiếm')).toBeTruthy()
    expect(role('combobox', 'Ngôn ngữ').value).toBe('vi')
    expect(role('button', 'Chèn')).toBeTruthy()
    expectNamed(lib.container)

    setLocale('en')
    expect(role('heading', 'Education Library')).toBeTruthy()
    expect(role('button', 'Insert')).toBeTruthy()
  })

  it('guards omitted slideCount in PresentationsView, MyTemplatesView, and TrashView', () => {
    const items = [
      { id: 'a', title: 'Item A' },
      { id: 'b', slideCount: null },
    ]
    const pv = render(<PresentationsView items={items} viewMode="grid" />)
    const mv = render(<MyTemplatesView templates={items} />)
    const tv = render(<TrashView trashItems={items} />)
    const check = (expected) => {
      for (const view of [pv, mv, tv]) {
        expect(view.container.textContent).toContain(expected)
        expect(view.container.textContent).not.toContain('{{count}}')
      }
    }
    check('0 slides')
    setLocale('vi')
    check('0 slide')
  })
})
