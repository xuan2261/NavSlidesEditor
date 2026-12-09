import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  Copy,
  LayoutTemplate,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Wand2,
} from 'lucide-react'
import { Button } from './ui/Button'
import { SlideNavigatorItem } from './slide-panel/slide-navigator-item'
import { deriveNavigatorContext, deriveNavigatorView } from './slide-panel/slide-thumbnail-preview'
import { useUiTranslation } from '../i18n/ui-locale'

const menuClass =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-hover focus:bg-hover focus:outline-none disabled:opacity-45'
const slideId = (slide, index) => slide?.id || `slide-${index}`

export default function SlidePanel(props) {
  const { t } = useUiTranslation()
  const {
    slides,
    currentIndex,
    onSelect,
    onAdd,
    onDelete,
    onDuplicate,
    onDuplicateChild,
    onDeleteSelected,
    onDuplicateSelected,
    onMove,
    onToggleLock,
    onToggleAutoAnimate,
    onAddVerticalSlide,
    onSelectVertical,
    currentVerticalIndex,
    onAddFromTemplate,
    resolution = {},
    designTokens,
    layoutMasters,
    pptxSemantic,
    layoutOptions = [],
    onApplyLayout,
    onChangeLayout,
    onDetachLayout,
  } = props
  const [selectedIds, setSelectedIds] = useState(
    () => new Set([slideId(slides[currentIndex], currentIndex)])
  )
  const [focusIndex, setFocusIndex] = useState(currentIndex)
  const [activeActionIndex, setActiveActionIndex] = useState(null)
  const [dragOverIndex, setDragOverIndex] = useState(null)
  const [ctxMenu, setCtxMenu] = useState(null)
  const dragIndexRef = useRef(null)
  const buttonsRef = useRef([])
  const originRef = useRef(null)
  const menuRef = useRef(null)
  const previousViews = useRef([])
  const previousContext = useRef(null)
  const options = { resolution, designTokens, layoutMasters, pptxSemantic }
  const context = deriveNavigatorContext(options, previousContext.current)
  previousContext.current = context
  // Slides and layout/token inputs may be mutated in place. Do not memoize this
  // admission pass by input identity; the immutable tree API validates first.
  const navigatorViews = slides.map((slide, index) => {
    const previous = previousViews.current[index]
    const view = deriveNavigatorView(slide, options, previous?.view, context)
    const children = (slide.children || []).map((child, childIndex) =>
      deriveNavigatorView(child, options, previous?.children[childIndex], context)
    )
    if (
      previous?.view === view &&
      children.length === previous.children.length &&
      children.every((child, childIndex) => child === previous.children[childIndex])
    )
      return previous
    return { view, children }
  })
  previousViews.current = navigatorViews
  const idValues = JSON.stringify(slides.map(slideId))
  const ids = useMemo(() => JSON.parse(idValues), [idValues])
  const effectiveSelectedIds = ids.some((id) => selectedIds.has(id))
    ? selectedIds
    : new Set([ids[currentIndex]])
  const selectedIndices = ids.flatMap((id, index) => (effectiveSelectedIds.has(id) ? [index] : []))

  const activeId = ids[currentIndex]
  const activatedIdRef = useRef(activeId)
  useEffect(() => {
    if (activatedIdRef.current !== activeId) {
      setSelectedIds(new Set([activeId]))
      setFocusIndex(currentIndex)
      activatedIdRef.current = activeId
    }
  }, [activeId, currentIndex])
  useLayoutEffect(() => {
    if (!ctxMenu || !menuRef.current) return
    menuRef.current.style.top = `${ctxMenu.y}px`
    menuRef.current.style.left = `${ctxMenu.x}px`
    menuRef.current.querySelector('[role="menuitem"]:not(:disabled)')?.focus()
  }, [ctxMenu])

  const activate = useCallback(
    (event, index) => {
      const id = ids[index]
      activatedIdRef.current = id
      setSelectedIds((previous) => {
        if (event.ctrlKey || event.metaKey) {
          const next = new Set(previous)
          next.has(id) ? next.delete(id) : next.add(id)
          return next
        }
        if (event.shiftKey && previous.size) {
          const anchor = ids.findIndex((candidate) => previous.has(candidate))
          return new Set(ids.slice(Math.min(anchor, index), Math.max(anchor, index) + 1))
        }
        return new Set([id])
      })
      onSelect(index)
    },
    [ids, onSelect]
  )

  const keyDown = useCallback(
    (event, index) => {
      const destination =
        event.key === 'ArrowDown'
          ? Math.min(index + 1, slides.length - 1)
          : event.key === 'ArrowUp'
            ? Math.max(index - 1, 0)
            : event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? slides.length - 1
                : null
      if (destination !== null) {
        event.preventDefault()
        setFocusIndex(destination)
        buttonsRef.current[destination]?.focus()
        return
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        activate(event, index)
      }
      if (event.key === 'F10' && event.shiftKey) {
        event.preventDefault()
        originRef.current = buttonsRef.current[index]
        const rect =
          buttonsRef.current[index]?.getBoundingClientRect() ??
          event.currentTarget.getBoundingClientRect()
        setCtxMenu({ x: rect.left + 12, y: rect.top + 12, index })
      }
    },
    [slides.length, activate]
  )

  const handleFocus = useCallback((index) => {
    setFocusIndex(index)
    setActiveActionIndex(index)
  }, [])

  const handleContextMenu = useCallback((event, index) => {
    event.preventDefault()
    originRef.current = buttonsRef.current[index]
    setCtxMenu({ x: event.clientX, y: event.clientY, index })
  }, [])

  const handleChildContextMenu = useCallback((event, index, childIndex) => {
    event.preventDefault()
    event.stopPropagation()
    originRef.current = event.currentTarget
    const rect = event.currentTarget.getBoundingClientRect()
    setCtxMenu({
      index,
      childIndex,
      x: event.type === 'contextmenu' ? event.clientX : rect.left + 12,
      y: event.type === 'contextmenu' ? event.clientY : rect.top + 12,
    })
  }, [])

  const handleDragStart = useCallback((event, index) => {
    dragIndexRef.current = index
  }, [])

  const handleDragOver = useCallback((event, index) => {
    event.preventDefault()
    setDragOverIndex(index)
  }, [])

  const handleDragLeave = useCallback(() => {
    setDragOverIndex(null)
  }, [])

  const handleDrop = useCallback(
    (event, index) => {
      event.preventDefault()
      if (dragIndexRef.current !== null && dragIndexRef.current !== index) {
        onMove(dragIndexRef.current, index)
      }
      dragIndexRef.current = null
      setDragOverIndex(null)
    },
    [onMove]
  )

  const handleDragEnd = useCallback(() => {
    dragIndexRef.current = null
    setDragOverIndex(null)
  }, [])

  const handleButtonRef = useCallback((node, index) => {
    buttonsRef.current[index] = node
  }, [])

  function closeMenu(restore = false) {
    setCtxMenu(null)
    if (restore) queueMicrotask(() => originRef.current?.focus())
  }

  return (
    <div className="slide-panel tour-step-slide-panel flex h-full w-[200px] flex-col border-r border-border bg-secondary">
      <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3 text-sm font-semibold">
        <span>{t('slidePanel.slides')}</span>
        <span aria-hidden="true" className="text-[11px] text-text-muted">
          {slides.length}
        </span>
      </div>
      <nav aria-label={t('slidePanel.slides')} className="flex-1 overflow-y-auto p-2">
        <ul className="space-y-2">
          {slides.map((_, index) => (
            <SlideNavigatorItem
              key={ids[index]}
              slide={navigatorViews[index].view.slide}
              renderViews={navigatorViews[index]}
              index={index}
              current={index === currentIndex}
              selected={effectiveSelectedIds.has(ids[index])}
              focused={index === focusIndex}
              actionsActive={index === activeActionIndex}
              dragOver={index === dragOverIndex}
              slideCount={slides.length}
              currentVerticalIndex={currentVerticalIndex}
              onSelectVertical={onSelectVertical}
              onActivate={activate}
              onFocus={handleFocus}
              onKeyDown={keyDown}
              onContextMenu={handleContextMenu}
              onChildContextMenu={handleChildContextMenu}
              onDuplicate={onDuplicate}
              onDelete={onDelete}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onDragEnd={handleDragEnd}
              buttonRef={handleButtonRef}
            />
          ))}
        </ul>
      </nav>
      {selectedIndices.length > 1 && (
        <div className="flex items-center gap-2 border-t p-2 text-xs">
          <span>{t('slidePanel.selectedCount', { count: selectedIndices.length })}</span>
          <Button
            variant="icon"
            title={t('slidePanel.duplicateAll')}
            onClick={() =>
              onDuplicateSelected
                ? onDuplicateSelected(selectedIndices)
                : selectedIndices.forEach(onDuplicate)
            }
          >
            <Copy size={12} /> {t('common.duplicate')}
          </Button>
          <Button
            variant="icon"
            title={t('slidePanel.deleteAll')}
            disabled={slides.length === selectedIndices.length}
            onClick={() =>
              onDeleteSelected
                ? onDeleteSelected(selectedIndices)
                : [...selectedIndices].reverse().forEach(onDelete)
            }
          >
            <Trash2 size={12} /> {t('common.delete')}
          </Button>
        </div>
      )}
      <div className="mt-auto flex flex-col gap-2 border-t p-4">
        <Button variant="secondary" className="add-slide-btn w-full" onClick={onAdd}>
          <Plus size={14} /> {t('slidePanel.addSlide')}
        </Button>
        {onAddFromTemplate && (
          <Button variant="secondary" onClick={onAddFromTemplate}>
            <LayoutTemplate size={14} /> {t('slidePanel.insertTemplate')}
          </Button>
        )}
      </div>
      {ctxMenu && (
        <>
          <div className="fixed inset-0 z-[9998]" onMouseDown={() => closeMenu()} />
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('slidePanel.actionsLabel')}
            tabIndex={-1}
            className="absolute z-[9999] min-w-[180px] rounded-lg border bg-card py-1"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                closeMenu(true)
                return
              }
              const items = [...menuRef.current.querySelectorAll('[role=menuitem]:not(:disabled)')]
              const current = items.indexOf(document.activeElement)
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                items[
                  (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
                ]?.focus()
              }
            }}
          >
            <button
              role="menuitem"
              className={menuClass}
              disabled={ctxMenu.childIndex !== undefined && !onDuplicateChild}
              onClick={() => {
                if (ctxMenu.childIndex === undefined) {
                  onDuplicate(ctxMenu.index)
                  closeMenu()
                } else {
                  onDuplicateChild(ctxMenu.index, ctxMenu.childIndex)
                  closeMenu(true)
                }
              }}
            >
              <Copy size={14} /> {t('slidePanel.menu.duplicate')}
            </button>
            {ctxMenu.childIndex === undefined && (
              <>
                <button
                  role="menuitem"
                  className={menuClass}
                  onClick={() => {
                    onToggleLock?.(ctxMenu.index)
                    closeMenu()
                  }}
                >
                  {slides[ctxMenu.index]?.locked ? <Unlock size={14} /> : <Lock size={14} />}{' '}
                  {slides[ctxMenu.index]?.locked
                    ? t('slidePanel.menu.unlock')
                    : t('slidePanel.menu.lock')}
                </button>
                <button
                  role="menuitem"
                  className={menuClass}
                  onClick={() => {
                    onToggleAutoAnimate?.(ctxMenu.index)
                    closeMenu()
                  }}
                >
                  <Wand2 size={14} />{' '}
                  {slides[ctxMenu.index]?.autoAnimate
                    ? t('slidePanel.menu.disableAutoAnimate')
                    : t('slidePanel.menu.enableAutoAnimate')}
                </button>
                <button
                  role="menuitem"
                  className={menuClass}
                  disabled={ctxMenu.index === 0}
                  onClick={() => {
                    onMove(ctxMenu.index, ctxMenu.index - 1)
                    closeMenu()
                  }}
                >
                  <ArrowUp size={14} /> {t('slidePanel.menu.moveUp')}
                </button>
                <button
                  role="menuitem"
                  className={menuClass}
                  disabled={ctxMenu.index === slides.length - 1}
                  onClick={() => {
                    onMove(ctxMenu.index, ctxMenu.index + 1)
                    closeMenu()
                  }}
                >
                  <ArrowDown size={14} /> {t('slidePanel.menu.moveDown')}
                </button>
                {onAddVerticalSlide && (
                  <button
                    role="menuitem"
                    className={menuClass}
                    onClick={() => {
                      onAddVerticalSlide(ctxMenu.index)
                      closeMenu()
                    }}
                  >
                    <ArrowDownRight size={14} /> {t('slidePanel.menu.addVerticalSlide')}
                  </button>
                )}
                {layoutOptions.length > 0 && (
                  <>
                    <label className="px-3 py-2 text-xs text-text-muted">
                      {t('slidePanel.menu.layout')}
                      <select
                        aria-label={t('slidePanel.menu.slideLayout')}
                        className="mt-1 w-full rounded border border-border bg-secondary px-1 py-1 text-xs"
                        value={slides[ctxMenu.index]?.layoutId || ''}
                        onChange={(event) => {
                          if (event.target.value)
                            onChangeLayout?.(event.target.value, ctxMenu.index)
                          closeMenu()
                        }}
                      >
                        <option value="">{t('slidePanel.menu.noLinkedLayout')}</option>
                        {layoutOptions.map((layout) => (
                          <option key={layout.id} value={layout.id}>
                            {layout.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      role="menuitem"
                      className={menuClass}
                      onClick={() => {
                        const id = layoutOptions[0]?.id
                        if (id) onApplyLayout?.(id, ctxMenu.index)
                        closeMenu()
                      }}
                    >
                      <LayoutTemplate size={14} /> {t('slidePanel.menu.applyLayout')}
                    </button>
                    {slides[ctxMenu.index]?.layoutId && (
                      <button
                        role="menuitem"
                        className={menuClass}
                        onClick={() => {
                          onDetachLayout?.(ctxMenu.index)
                          closeMenu()
                        }}
                      >
                        <LayoutTemplate size={14} /> {t('slidePanel.menu.detachLayout')}
                      </button>
                    )}
                  </>
                )}
                <button
                  role="menuitem"
                  className={`${menuClass} text-danger`}
                  disabled={slides.length <= 1}
                  onClick={() => {
                    onDelete(ctxMenu.index)
                    closeMenu()
                  }}
                >
                  <Trash2 size={14} /> {t('slidePanel.menu.delete')}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
