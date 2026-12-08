import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import CanvasElement from './canvas-element-wrapper'

const baseElement = {
  id: 'video-1',
  type: 'video',
  x: 0,
  y: 0,
  width: 320,
  height: 180,
  src: 'https://example.com/video.ogv',
  controls: true,
  playbackRate: 1,
}

function renderCanvasElement(element, props = {}) {
  const handlers = {
    onPointerDown: vi.fn(),
    onClick: vi.fn(),
    onDoubleClick: vi.fn(),
    onContextMenu: vi.fn(),
    onCropHandleDown: vi.fn(),
    onCommitCrop: vi.fn(),
    onUpdateElement: vi.fn(),
    onDeleteElement: vi.fn(),
    onStartEdit: vi.fn(),
    ...props.handlers,
  }
  return {
    handlers,
    ...render(
      <CanvasElement
        element={element}
        isSelected={props.isSelected ?? false}
        selectedElementCount={props.selectedElementCount}
        isEditing={props.isEditing ?? false}
        isCropping={props.isCropping ?? false}
        cropState={null}
        isDragging={props.isDragging ?? false}
        slideWidth={props.slideWidth}
        slideLocked={props.slideLocked ?? false}
        slideHeight={props.slideHeight}
        editor={null}
        onPointerDown={handlers.onPointerDown}
        onClick={handlers.onClick}
        onDoubleClick={handlers.onDoubleClick}
        onContextMenu={handlers.onContextMenu}
        onCropHandleDown={handlers.onCropHandleDown}
        onCommitCrop={handlers.onCommitCrop}
        onUpdateElement={handlers.onUpdateElement}
        onDeleteElement={handlers.onDeleteElement}
        onStartEdit={handlers.onStartEdit}
        iconPaths={{}}
      />
    ),
  }
}

describe('CanvasElement video playback', () => {
  it.each(['audio', 'video'])('applies authored %s volume to its HTMLMediaElement', (type) => {
    const { container } = renderCanvasElement({ ...baseElement, type, volume: 0.2 })
    const media = container.querySelector(type)
    expect(media).toBeInstanceOf(HTMLMediaElement)
    expect(media.volume).toBe(0.2)
  })

  it('[F4 red defect:canvas.keyboard] exposes focusable element semantics', () => {
    renderCanvasElement(baseElement)
    const wrapper = screen.getByTestId('slide-element-video-1')

    expect(wrapper.getAttribute('role')).toBe('group')
    expect(wrapper.getAttribute('tabindex')).toBe('0')
    expect(wrapper.getAttribute('aria-label')).toBe('video element')
    expect(wrapper.getAttribute('data-selected')).toBe('false')
    expect(wrapper.hasAttribute('aria-selected')).toBe(false)
  })

  it('[F4] includes useful sanitized content in the accessible element name', () => {
    renderCanvasElement({
      id: 'text-1',
      type: 'text',
      x: 0,
      y: 0,
      width: 200,
      height: 80,
      content: '<p>Quarterly <strong>Goals</strong></p>',
      locked: true,
    })

    expect(screen.getByTestId('slide-element-text-1').getAttribute('aria-label')).toBe(
      'text element, "Quarterly Goals", locked'
    )
  })

  it('[red defect:canvas.keyboard] selects focused elements with Enter or Space', () => {
    const { handlers } = renderCanvasElement(baseElement)
    const wrapper = screen.getByTestId('slide-element-video-1')

    fireEvent.keyDown(wrapper, { key: 'Enter' })
    fireEvent.keyDown(wrapper, { key: ' ' })

    expect(handlers.onClick).toHaveBeenCalledTimes(2)
  })

  it('[F5] nudges selected unlocked elements', () => {
    const { handlers } = renderCanvasElement(baseElement, { isSelected: true })
    const wrapper = screen.getByTestId('slide-element-video-1')

    fireEvent.keyDown(wrapper, { key: 'ArrowRight', shiftKey: true })

    expect(handlers.onUpdateElement).toHaveBeenCalledWith('video-1', { x: 10, y: 0 })
  })

  it('[F5] nudges selected elements by 1px without Shift', () => {
    const { handlers } = renderCanvasElement(baseElement, { isSelected: true })
    const wrapper = screen.getByTestId('slide-element-video-1')

    fireEvent.keyDown(wrapper, { key: 'ArrowRight' })

    expect(handlers.onUpdateElement).toHaveBeenCalledWith('video-1', { x: 1, y: 0 })
  })

  it('[red defect:canvas.keyboard] lets document shortcuts handle multi-selection delete and nudge', () => {
    const { handlers } = renderCanvasElement(baseElement, {
      isSelected: true,
      selectedElementCount: 2,
    })
    const wrapper = screen.getByTestId('slide-element-video-1')

    const arrow = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    })
    const del = new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })
    wrapper.dispatchEvent(arrow)
    wrapper.dispatchEvent(del)

    expect(arrow.defaultPrevented).toBe(false)
    expect(del.defaultPrevented).toBe(false)
    expect(handlers.onUpdateElement).not.toHaveBeenCalled()
    expect(handlers.onDeleteElement).not.toHaveBeenCalled()
  })

  it('[red defect:canvas.keyboard] enters edit mode for selected text-like elements', () => {
    const { handlers } = renderCanvasElement(
      { id: 'text-1', type: 'text', x: 0, y: 0, width: 200, height: 80, content: '<p>Hi</p>' },
      { isSelected: true }
    )
    const wrapper = screen.getByTestId('slide-element-text-1')

    fireEvent.keyDown(wrapper, { key: 'F2' })

    expect(handlers.onStartEdit).toHaveBeenCalledWith('text-1')
  })

  it('[red defect:canvas.keyboard] does not mutate locked elements through keyboard paths', () => {
    const { handlers } = renderCanvasElement({ ...baseElement, locked: true }, { isSelected: true })
    const wrapper = screen.getByTestId('slide-element-video-1')

    fireEvent.keyDown(wrapper, { key: 'ArrowDown' })
    fireEvent.keyDown(wrapper, { key: 'Backspace' })

    expect(handlers.onUpdateElement).not.toHaveBeenCalled()
    expect(handlers.onDeleteElement).not.toHaveBeenCalled()
  })

  it('does not edit, nudge, or delete elements when the slide is locked', () => {
    const { handlers } = renderCanvasElement(baseElement, {
      isSelected: true,
      slideLocked: true,
    })
    const wrapper = screen.getByTestId('slide-element-video-1')

    fireEvent.keyDown(wrapper, { key: 'F2' })
    fireEvent.keyDown(wrapper, { key: 'ArrowDown' })
    fireEvent.keyDown(wrapper, { key: 'Backspace' })

    expect(handlers.onStartEdit).not.toHaveBeenCalled()
    expect(handlers.onUpdateElement).not.toHaveBeenCalled()
    expect(handlers.onDeleteElement).not.toHaveBeenCalled()
  })

  it('clamps focused keyboard nudges to the slide right and bottom edges', () => {
    const { handlers } = renderCanvasElement(
      { ...baseElement, x: 90, y: 70, width: 20, height: 30 },
      { isSelected: true, slideWidth: 100, slideHeight: 100 }
    )
    const wrapper = screen.getByTestId('slide-element-video-1')

    fireEvent.keyDown(wrapper, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(wrapper, { key: 'ArrowDown', shiftKey: true })

    expect(handlers.onUpdateElement).toHaveBeenNthCalledWith(1, 'video-1', { x: 80, y: 70 })
    expect(handlers.onUpdateElement).toHaveBeenNthCalledWith(2, 'video-1', { x: 80, y: 70 })
  })

  it('clamps a rotated keyboard nudge against its visual right edge', () => {
    const element = {
      ...baseElement,
      x: 960 - 50 - 50 * Math.SQRT2,
      y: 200,
      width: 100,
      height: 100,
      rotation: 45,
    }
    const { handlers } = renderCanvasElement(element, { isSelected: true })
    fireEvent.keyDown(screen.getByTestId('slide-element-video-1'), {
      key: 'ArrowRight',
      shiftKey: true,
    })
    const [, updates] = handlers.onUpdateElement.mock.calls[0]
    expect(updates.x + 50 + 50 * Math.SQRT2).toBeCloseTo(960)
    expect(updates.y).toBe(200)
  })

  it.each(['video', 'audio'])(
    'lets nested %s controls own arrow keys without changing geometry',
    (type) => {
      const { handlers } = renderCanvasElement({ ...baseElement, type }, { isSelected: true })
      const event = new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
      })
      screen.getByTestId('slide-element-video-1').querySelector(type).dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
      expect(handlers.onUpdateElement).not.toHaveBeenCalled()
    }
  )

  it.each([false, true])('keeps rounded image content clipped with selected=%s', (isSelected) => {
    const image = { ...baseElement, type: 'image', src: '/image.png', borderRadius: 24 }
    renderCanvasElement(image, { isSelected })
    const clip = screen.getByTestId('slide-element-video-1').querySelector('img').parentElement
    expect(clip.style.borderRadius).toBe('24px')
    expect(clip.style.overflow).toBe('hidden')
  })

  it('keeps unselected line wrappers clickable', () => {
    renderCanvasElement({
      id: 'line-1',
      type: 'line',
      x: 0,
      y: 0,
      width: 200,
      height: 40,
      stroke: '#fff',
      strokeWidth: 2,
    })
    const wrapper = screen.getByTestId('slide-element-line-1')
    expect(wrapper.style.pointerEvents).toBe('auto')
    expect(wrapper.style.overflow).toBe('visible')
    expect(wrapper.querySelectorAll('path')).toHaveLength(2)
    expect(wrapper.querySelector('path[stroke="transparent"]')).toBeTruthy()
  })

  it('updates playbackRate when the selected video element changes', () => {
    const { rerender } = renderCanvasElement(baseElement)
    const wrapper = screen.getByTestId('slide-element-video-1')
    const video = wrapper.querySelector('video')

    expect(video.playbackRate).toBe(1)

    rerender(
      <CanvasElement
        element={{ ...baseElement, playbackRate: 1.25 }}
        isSelected={false}
        isEditing={false}
        isCropping={false}
        cropState={null}
        isDragging={false}
        editor={null}
        onPointerDown={vi.fn()}
        onClick={vi.fn()}
        onDoubleClick={vi.fn()}
        onContextMenu={vi.fn()}
        onCropHandleDown={vi.fn()}
        onCommitCrop={vi.fn()}
        onUpdateElement={vi.fn()}
        iconPaths={{}}
      />
    )

    expect(video.playbackRate).toBe(1.25)
  })

  it.each(['video', 'audio'])(
    'uses the edited %s playback interval after rerender and removes it on unmount',
    (type) => {
      const { rerender, unmount } = renderCanvasElement({
        ...baseElement,
        type,
        startTime: 0.2,
        endTime: 0.8,
      })
      const video = screen.getByTestId('slide-element-video-1').querySelector(type)
      const pause = vi.spyOn(video, 'pause').mockImplementation(() => {})
      try {
        fireEvent.loadedMetadata(video)
        expect(video.currentTime).toBe(0.2)
        video.currentTime = 0.9
        fireEvent.timeUpdate(video)
        expect(video.currentTime).toBe(0.8)
        expect(pause).toHaveBeenCalledOnce()
        rerender(<CanvasElement element={{ ...baseElement, type, startTime: 0.4, endTime: 1.5 }} />)
        video.currentTime = 0.9
        fireEvent.timeUpdate(video)
        expect(video.currentTime).toBe(0.9)
        video.currentTime = 1.6
        fireEvent.timeUpdate(video)
        expect(video.currentTime).toBe(1.5)
        unmount()
        video.currentTime = 1.6
        fireEvent.timeUpdate(video)
        expect(video.currentTime).toBe(1.6)
      } finally {
        pause.mockRestore()
      }
    }
  )

  it('applies video autoplay in the canvas preview', () => {
    renderCanvasElement({ ...baseElement, autoplay: true })
    expect(screen.getByTestId('slide-element-video-1').querySelector('video').autoplay).toBe(true)
  })

  it('does not start canvas dragging from native video controls', () => {
    const { handlers } = renderCanvasElement(baseElement)
    fireEvent.pointerDown(screen.getByTestId('slide-element-video-1').querySelector('video'), {
      button: 0,
    })
    expect(handlers.onPointerDown).not.toHaveBeenCalled()
  })

  it('uses legacy videoUrl only when src is absent', () => {
    const legacyVideo = { ...baseElement, videoUrl: 'https://example.com/from-url.mp4' }
    delete legacyVideo.src
    renderCanvasElement({
      ...legacyVideo,
      startTime: 5,
      endTime: 12,
    })
    const wrapper = screen.getByTestId('slide-element-video-1')
    const video = wrapper.querySelector('video')

    expect(video.getAttribute('src')).toBe('https://example.com/from-url.mp4')
    expect(video.currentTime).toBe(5)
  })

  it('does not resurrect videoUrl when the persisted src is explicitly blank', () => {
    renderCanvasElement({
      ...baseElement,
      src: '',
      videoUrl: 'https://example.com/legacy.mp4',
    })
    const wrapper = screen.getByTestId('slide-element-video-1')
    const video = wrapper.querySelector('video')

    expect(video.getAttribute('src')).toBe('')
  })

  it('uses canonical src before stale legacy videoUrl', () => {
    renderCanvasElement({
      ...baseElement,
      src: 'https://example.com/current.mp4',
      videoUrl: 'https://example.com/stale.mp4',
      startTime: 3,
    })
    const wrapper = screen.getByTestId('slide-element-video-1')
    const video = wrapper.querySelector('video')

    expect(video.getAttribute('src')).toBe('https://example.com/current.mp4')
    expect(video.currentTime).toBe(3)
  })

  it('applies audio preview flags consistently with export attributes', () => {
    renderCanvasElement({
      id: 'audio-1',
      type: 'audio',
      x: 0,
      y: 0,
      width: 300,
      height: 60,
      src: '/uploads/a.mp3',
      autoplay: true,
      loop: true,
      muted: true,
    })
    const wrapper = screen.getByTestId('slide-element-audio-1')
    const audio = wrapper.querySelector('audio')

    expect(audio.getAttribute('src')).toBe('/uploads/a.mp3')
    expect(audio.autoplay).toBe(true)
    expect(audio.loop).toBe(true)
    expect(audio.muted).toBe(true)
    expect(audio.controls).toBe(true)
  })

  it('honors disabled audio controls in the canvas preview', () => {
    renderCanvasElement({
      id: 'audio-without-controls',
      type: 'audio',
      x: 0,
      y: 0,
      width: 300,
      height: 60,
      src: '/uploads/a.mp3',
      controls: false,
    })

    const audio = screen.getByTestId('slide-element-audio-without-controls').querySelector('audio')
    expect(audio.controls).toBe(false)
  })

  it('neutralizes unsafe media URLs on canvas', () => {
    renderCanvasElement({
      ...baseElement,
      src: 'javascript:alert(1)',
      poster: 'file:///secret.png',
    })
    const wrapper = screen.getByTestId('slide-element-video-1')
    const video = wrapper.querySelector('video')

    expect(video.getAttribute('src')).toBe('')
    expect(video.getAttribute('poster')).toBeNull()
  })
})

describe('CanvasElement PPTX text insets', () => {
  const textElement = {
    id: 'text-1',
    type: 'text',
    x: 0,
    y: 0,
    width: 200,
    height: 80,
    content: '<p>Hi</p>',
  }

  it('applies imported px text insets as inline padding', () => {
    renderCanvasElement({
      ...textElement,
      _pptxImportMeta: {
        textInsets: { left: 10, right: 11, top: 5, bottom: 6 },
        textInsetsUnit: 'px',
      },
    })

    const content = screen.getByTestId('slide-element-text-1').querySelector('.slide-text-content')
    expect(content.style.paddingLeft).toBe('10px')
    expect(content.style.paddingRight).toBe('11px')
    expect(content.style.paddingTop).toBe('5px')
    expect(content.style.paddingBottom).toBe('6px')
  })

  it('converts legacy unmarked text insets from pt to px before rendering', () => {
    renderCanvasElement({
      ...textElement,
      _pptxImportMeta: {
        textInsets: { left: 7.2, right: 7.2, top: 3.6, bottom: 3.6 },
      },
    })

    const content = screen.getByTestId('slide-element-text-1').querySelector('.slide-text-content')
    expect(content.style.paddingLeft).toBe('9.6px')
    expect(content.style.paddingTop).toBe('4.8px')
  })

  it('applies wrap-safe layout only to imported PPTX text', () => {
    const { rerender } = renderCanvasElement(textElement)
    let content = screen.getByTestId('slide-element-text-1').querySelector('.slide-text-content')
    expect(content.style.overflowWrap).toBe('')

    rerender(
      <CanvasElement
        element={{ ...textElement, _pptxImportMeta: { textFit: 'wrap', version: 1 } }}
        isSelected={false}
        isEditing={false}
        isCropping={false}
        cropState={null}
        isDragging={false}
        editor={null}
        onPointerDown={vi.fn()}
        onClick={vi.fn()}
        onDoubleClick={vi.fn()}
        onContextMenu={vi.fn()}
        onCropHandleDown={vi.fn()}
        onCommitCrop={vi.fn()}
        onUpdateElement={vi.fn()}
        iconPaths={{}}
      />
    )

    const importedWrapper = screen.getByTestId('slide-element-text-1')
    content = importedWrapper.querySelector('.slide-text-content')
    expect(importedWrapper.style.overflow).toBe('visible')
    expect(content.style.overflow).toBe('visible')
    expect(content.style.overflowWrap).toBe('anywhere')
    expect(content.style.whiteSpace).toBe('pre-wrap')
    expect(content.style.wordBreak).toBe('normal')
  })
})

describe('CanvasElement image crop diagnostics', () => {
  const imageElement = {
    id: 'image-1',
    type: 'image',
    x: 0,
    y: 0,
    width: 200,
    height: 100,
    src: '/uploads/image.png',
    objectFit: 'contain',
  }

  it('renders persisted image borders in the editor canvas', () => {
    renderCanvasElement({ ...imageElement, borderWidth: 2, borderColor: '#336699' })
    const image = screen
      .getByTestId('slide-element-image-1')
      .querySelector('[data-element-content] > div')
    const expectedStyle = document.createElement('div').style
    expectedStyle.borderColor = '#336699'
    expect(image.style.borderWidth).toBe('2px')
    expect(image.style.borderStyle).toBe('solid')
    expect(image.style.borderColor).toBe(expectedStyle.borderColor)
  })

  it('does not mark regular images as source-cropped', () => {
    renderCanvasElement(imageElement)
    const wrapper = screen.getByTestId('slide-element-image-1')
    expect(wrapper.getAttribute('data-pptx-crop-intent')).toBeNull()
  })

  it('marks imported source crop metadata for audit diagnostics', () => {
    renderCanvasElement({
      ...imageElement,
      imageW: 250,
      imageH: 120,
      imageOffsetX: -20,
      imageOffsetY: -10,
      _pptxImportMeta: {
        sourceCrop: true,
        cropData: { left: 0.1, right: 0.1, top: 0.05, bottom: 0.05 },
      },
    })
    const wrapper = screen.getByTestId('slide-element-image-1')
    expect(wrapper.getAttribute('data-pptx-crop-intent')).toBe('source-crop')
    expect(wrapper.getAttribute('data-pptx-crop-data')).toContain('"left":0.1')
  })
})

describe('CanvasElement code walkthrough', () => {
  it('[cap:element.code depth:behavior] highlights default walkthrough line range', () => {
    renderCanvasElement({
      id: 'code-1',
      type: 'code',
      x: 0,
      y: 0,
      width: 400,
      height: 240,
      content: 'const a = 1\nconst b = 2\nreturn a + b',
      language: 'javascript',
      walkthroughSteps: [{ label: 'Return', startLine: 2, endLine: 3 }],
      defaultStepIndex: 0,
    })

    const wrapper = screen.getByTestId('slide-element-code-1')
    expect(
      wrapper.querySelector('[data-code-line="1"]').getAttribute('data-walkthrough-active')
    ).toBeNull()
    expect(
      wrapper.querySelector('[data-code-line="2"]').getAttribute('data-walkthrough-active')
    ).toBe('true')
    expect(
      wrapper.querySelector('[data-code-line="3"]').getAttribute('data-walkthrough-active')
    ).toBe('true')
  })

  it('[cap:element.code depth:behavior] renders plaintext for unsupported legacy languages', () => {
    renderCanvasElement({
      id: 'code-legacy',
      type: 'code',
      x: 0,
      y: 0,
      width: 400,
      height: 240,
      content: 'legacy <tag>',
      language: 'made-up-language',
      walkthroughSteps: [{ label: 'Legacy', startLine: 1, endLine: 1 }],
      defaultStepIndex: 0,
    })

    const wrapper = screen.getByTestId('slide-element-code-legacy')
    expect(wrapper.querySelector('[data-code-line="1"]').textContent).toBe('legacy <tag>')
    expect(
      wrapper.querySelector('[data-code-line="1"]').getAttribute('data-walkthrough-active')
    ).toBe('true')
  })
})

describe('CanvasElement html embed sandbox', () => {
  const htmlElement = {
    id: 'html-1',
    type: 'html',
    x: 0,
    y: 0,
    width: 500,
    height: 380,
    content:
      '<script src="https://cdn.jsdelivr.net/npm/animejs@3.2.2/lib/anime.min.js"></script><div id="anim"></div>',
  }

  it('[cap:element.html depth:behavior] enables iframe interaction after the element is selected', () => {
    renderCanvasElement(htmlElement, { isSelected: true })
    const wrapper = screen.getByTestId('slide-element-html-1')
    const iframe = wrapper.querySelector('iframe')

    expect(iframe.style.pointerEvents).toBe('auto')
  })

  it('keeps pointerEvents none on selected neural-net embeds so double-click and drag hit the wrapper', () => {
    renderCanvasElement(
      {
        ...htmlElement,
        id: 'nn-1',
        embedKind: 'neural-net',
        content: '<!doctype html><html><body><div class="pxnn"></div></body></html>',
        htmlDependencies: {
          network: false,
          offlineCapable: true,
          resources: [],
          dynamicResources: [],
        },
      },
      { isSelected: true }
    )
    const wrapper = screen.getByTestId('slide-element-nn-1')
    const iframe = wrapper.querySelector('iframe')

    expect(iframe.style.pointerEvents).toBe('none')
    expect(iframe.getAttribute('title')).toBe('Neural network diagram')
  })
})

describe('CanvasElement presentation actions', () => {
  it('keeps a hotspot selectable with mouse and keyboard in edit mode', () => {
    const { handlers } = renderCanvasElement({
      id: 'hotspot',
      type: 'shape',
      x: 0,
      y: 0,
      width: 100,
      height: 40,
      action: { kind: 'url', url: 'https://example.test', hotspot: true },
    })
    const wrapper = screen.getByTestId('slide-element-hotspot')
    expect(wrapper.textContent).toContain('Hotspot')
    fireEvent.click(wrapper)
    fireEvent.keyDown(wrapper, { key: 'Enter' })
    expect(handlers.onClick).toHaveBeenCalledTimes(2)
  })

  it('prevents default navigation when clicking a link inside a preview text element', () => {
    const { handlers } = renderCanvasElement({
      id: 'text-link',
      type: 'text',
      x: 0,
      y: 0,
      width: 240,
      height: 80,
      content: '<p><a href="https://example.test/docs">Open Docs</a></p>',
    })
    const link = screen.getByRole('link', { name: 'Open Docs' })
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true })
    link.dispatchEvent(clickEvent)

    expect(clickEvent.defaultPrevented).toBe(true)
    expect(handlers.onClick).toHaveBeenCalledTimes(1)
  })

  it('renders an alert fallback instead of crashing when pptxPicture is malformed', () => {
    renderCanvasElement({
      id: 'bad-picture',
      type: 'image',
      x: 0,
      y: 0,
      width: 200,
      height: 150,
      src: '/uploads/bad.png',
      pptxPicture: { invalid: true, srcRect: { l: 'not-a-number' } },
    })
    const alert = screen.getByRole('alert')
    expect(alert.getAttribute('data-render-error')).toBeTruthy()
  })
})
