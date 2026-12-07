import { useEffect, useLayoutEffect, useState, useRef, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { io } from 'socket.io-client'
import { cleanLang } from 'revealjs-shared'
import { useRevealPreviewFrame } from '../hooks/use-reveal-preview-frame'
import { useAnnotationSync } from '../hooks/use-annotation-sync.js'
import { useLiveTimerSync } from '../hooks/use-live-timer-sync.js'
import { TimerContext } from '../contexts/timer-context-state-provider.jsx'
import { BlackScreenOverlay } from '../components/black-screen-overlay.jsx'
import { getShortcuts } from '../utils/default-keyboard-shortcut-definitions-registry.js'

function readInitialLang() {
  try {
    const raw = new URLSearchParams(window.location.search).get('lang')
    return cleanLang(raw) || ''
  } catch {
    return ''
  }
}

function getAnnotationBucketKey(slideIndex, verticalIndex = 0) {
  return verticalIndex ? `${slideIndex}:${verticalIndex}` : String(slideIndex)
}

function publishTimerStates(states) {
  const now = Date.now()
  window.__timerStates = Object.fromEntries(
    Object.entries(states).map(([id, state]) => [
      id,
      {
        remaining:
          state.running && state.endedAt
            ? Math.max(0, Math.ceil((state.endedAt - now) / 1000))
            : (state.pausedRemaining ?? state.remaining ?? state.duration),
        duration: state.duration,
        running: state.running,
        endedAt: state.endedAt,
      },
    ])
  )
}

export default function LiveViewPage() {
  const { roomCode } = useParams()
  return <LiveViewSession key={roomCode} roomCode={roomCode} />
}

function LiveViewSession({ roomCode }) {
  // Socket reference shared across callbacks
  const socketRef = useRef(null)
  const [socket, setSocket] = useState(null)
  const presenterLeftRef = useRef(false)
  const presenterStateRevisionRef = useRef(0)

  // Annotation strokes keyed by horizontal and vertical slide indices so
  // strokes never bleed across nested slides. The displayed set is derived
  // from the current slide.
  const [strokesBySlide, setStrokesBySlide] = useState({})

  // Slideshow overlay
  const [overlayColor, setOverlayColor] = useState(null) // 'black' | 'white' | null

  const [isConnected, setIsConnected] = useState(false)
  const [hasConnected, setHasConnected] = useState(false)
  const [reconnectAttempt, setReconnectAttempt] = useState(0)
  const [presenterLeft, setPresenterLeft] = useState(false)
  const [presenterReconnecting, setPresenterReconnecting] = useState(false)
  const [roomEnded, setRoomEnded] = useState(false)
  const [htmlContent, setHtmlContent] = useState('')
  const [liveState, setLiveState] = useState({ slideIndex: 0, verticalIndex: 0, fragmentIndex: 0 })
  const [cursorPos, setCursorPos] = useState(null)
  const [laserPos, setLaserPos] = useState(null)
  const [viewerCount, setViewerCount] = useState(0)
  const [availableLanguages, setAvailableLanguages] = useState([])
  const [selectedLang, setSelectedLang] = useState(() => readInitialLang())
  const selectedLangRef = useRef(selectedLang)
  const [roomNotFound, setRoomNotFound] = useState(false)
  const [joinError, setJoinError] = useState('')
  const { iframeRef } = useRevealPreviewFrame(htmlContent, liveState)
  const [iframeElement, setIframeElement] = useState(null)

  const handleIframeRef = useCallback(
    (node) => {
      iframeRef.current = node
      setIframeElement(node)
    },
    [iframeRef]
  )

  const handleOverlayKeyDown = useCallback((event) => {
    if (event.defaultPrevented || event.isComposing) return

    const target = event.target
    const tag = target?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable)
      return

    const shortcuts = getShortcuts({})

    const normalizeKey = (keyboardEvent) => {
      const mods = []
      if (keyboardEvent.ctrlKey || keyboardEvent.metaKey) mods.push('Ctrl')
      if (keyboardEvent.shiftKey) mods.push('Shift')
      if (keyboardEvent.altKey) mods.push('Alt')
      const key =
        keyboardEvent.key.length === 1 ? keyboardEvent.key.toUpperCase() : keyboardEvent.key
      return mods.length > 0 ? [...mods, key].join('+') : key
    }

    const shortcut = shortcuts.find((item) => item.activeKey === normalizeKey(event))
    if (!shortcut) return

    if (shortcut.id === 'blackScreen') {
      event.preventDefault()
      setOverlayColor('black')
      return
    }
    if (shortcut.id === 'whiteScreen') {
      event.preventDefault()
      setOverlayColor('white')
      return
    }
    if (shortcut.id === 'escape') {
      event.preventDefault()
      setOverlayColor((currentOverlayColor) => (currentOverlayColor ? null : currentOverlayColor))
    }
  }, [])

  // A focused same-origin presentation iframe does not bubble keyboard events to its parent.
  useLayoutEffect(() => {
    document.addEventListener('keydown', handleOverlayKeyDown)

    const iframe = iframeElement
    let iframeDocument = null
    const attachIframeKeyboardHandler = () => {
      const nextDocument = iframe?.contentDocument
      if (!nextDocument || nextDocument === iframeDocument) return

      iframeDocument?.removeEventListener('keydown', handleOverlayKeyDown)
      nextDocument.addEventListener('keydown', handleOverlayKeyDown)
      iframeDocument = nextDocument
    }

    attachIframeKeyboardHandler()
    iframe?.addEventListener('load', attachIframeKeyboardHandler)

    return () => {
      document.removeEventListener('keydown', handleOverlayKeyDown)
      iframe?.removeEventListener('load', attachIframeKeyboardHandler)
      iframeDocument?.removeEventListener('keydown', handleOverlayKeyDown)
    }
  }, [handleOverlayKeyDown, iframeElement])

  // 1. Socket.IO connection
  useEffect(() => {
    presenterStateRevisionRef.current += 1
    presenterLeftRef.current = false

    const nextSocket = io({
      path: '/ws',
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    })
    socketRef.current = nextSocket // make available for timer/event bridge hooks immediately
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Socket setup intentionally publishes the external socket instance from its effect.
    setSocket(nextSocket)
    let cancelled = false
    const isCurrentSocket = () => !cancelled && socketRef.current === nextSocket
    const invalidatePresenterPoll = () => {
      if (!isCurrentSocket()) return
      presenterStateRevisionRef.current += 1
    }
    const handleReconnectAttempt = (attempt) => {
      if (!isCurrentSocket()) return
      setReconnectAttempt((prev) => (typeof attempt === 'number' ? attempt : prev + 1))
    }

    nextSocket.on('reconnect_attempt', handleReconnectAttempt)
    nextSocket.io?.on?.('reconnect_attempt', handleReconnectAttempt)

    nextSocket.on('connect_error', (err) => {
      if (!isCurrentSocket()) return
      setIsConnected(false)
      setJoinError(err.message || 'Connection failed')
    })

    nextSocket.on('connect', () => {
      if (!isCurrentSocket()) return
      invalidatePresenterPoll()
      setIsConnected(true)
      setHasConnected(true)
      setReconnectAttempt(0)
      setJoinError('')
      nextSocket.emit('join-room', {
        roomId: roomCode,
        role: 'viewer',
        ...(selectedLangRef.current ? { lang: selectedLangRef.current } : {}),
      })
    })

    nextSocket.on('disconnect', () => {
      if (!isCurrentSocket()) return
      invalidatePresenterPoll()
      setIsConnected(false)
    })

    nextSocket.on('sync-state', (state) => {
      if (!isCurrentSocket()) return
      setLiveState({
        slideIndex: state.slideIndex || 0,
        verticalIndex: state.verticalIndex || 0,
        fragmentIndex: state.fragmentIndex || 0,
      })
    })

    nextSocket.on('navigate', ({ slideIndex, verticalIndex = 0, fragmentIndex = 0 }) => {
      if (!isCurrentSocket()) return
      setLiveState({ slideIndex: slideIndex || 0, verticalIndex, fragmentIndex })
    })

    nextSocket.on('cursor-move', ({ x, y }) => {
      if (!isCurrentSocket()) return
      setCursorPos({ x, y })
    })

    nextSocket.on('laser', ({ x, y, active }) => {
      if (!isCurrentSocket()) return
      setLaserPos(active ? { x, y } : null)
    })

    // Presenter disconnected (room survives, may reconnect) or left (room ended)
    nextSocket.on('presenter-status', ({ hasPresenter, presenterConnected }) => {
      if (!isCurrentSocket() || presenterLeftRef.current) return
      invalidatePresenterPoll()
      setPresenterReconnecting(presenterConnected === true && hasPresenter === false)
    })
    nextSocket.on('presenter-disconnected', () => {
      if (!isCurrentSocket() || presenterLeftRef.current) return
      invalidatePresenterPoll()
      setPresenterReconnecting(true)
    })
    nextSocket.on('presenter-reconnected', () => {
      if (!isCurrentSocket() || presenterLeftRef.current) return
      invalidatePresenterPoll()
      setPresenterReconnecting(false)
    })
    nextSocket.on('presenter-left', () => {
      if (!isCurrentSocket()) return
      invalidatePresenterPoll()
      presenterLeftRef.current = true
      setPresenterLeft(true)
      setRoomEnded(false)
      setRoomNotFound(false)
      setPresenterReconnecting(false)
    })
    nextSocket.on('room-ended', () => {
      if (!isCurrentSocket() || presenterLeftRef.current) return
      invalidatePresenterPoll()
      setRoomEnded(true)
      setPresenterReconnecting(false)
    })

    nextSocket.on('viewer-count', ({ count }) => {
      if (!isCurrentSocket()) return
      setViewerCount(count)
    })
    nextSocket.on('room-not-found', () => {
      if (!isCurrentSocket()) return
      invalidatePresenterPoll()
      setRoomNotFound(true)
    })
    nextSocket.on('join-error', ({ message }) => {
      if (!isCurrentSocket()) return
      invalidatePresenterPoll()
      setJoinError(message || 'Failed to join live room')
      setRoomNotFound(true)
    })

    // When we receive presentation data (HTML), render it
    nextSocket.on('presentation-data', (data) => {
      if (!isCurrentSocket() || !data.html) return
      invalidatePresenterPoll()
      setRoomNotFound(false)
      setHtmlContent(data.html)
    })

    nextSocket.on('presentation-meta', (meta) => {
      if (!isCurrentSocket()) return
      const langs = Array.isArray(meta?.availableLanguages)
        ? [
            ...new Set(
              meta.availableLanguages.filter((tag) => typeof tag === 'string' && tag.trim())
            ),
          ]
        : []
      setAvailableLanguages(langs)
    })

    // Check if the room exists
    const checkRoom = async () => {
      const presenterStateRevision = presenterStateRevisionRef.current
      try {
        const roomRes = await fetch(`/api/live/room/${roomCode}`)
        if (roomRes.status === 404) {
          if (!cancelled) setRoomNotFound(true)
          return
        }
        if (!roomRes.ok) return
        const roomData = await roomRes.json()
        if (cancelled) return
        if (!roomData.exists) {
          setRoomNotFound(true)
          return
        }
        if (
          presenterStateRevision === presenterStateRevisionRef.current &&
          !presenterLeftRef.current
        ) {
          setPresenterReconnecting(
            roomData.presenterConnected === true && roomData.hasPresenter === false
          )
        }
      } catch (err) {
        // Preserve socket reconnection during transient gateway/network outages.
        console.error('Failed to check room', err)
      }
    }
    checkRoom()

    return () => {
      cancelled = true
      nextSocket.io?.off?.('reconnect_attempt', handleReconnectAttempt)
      if (socketRef.current === nextSocket) socketRef.current = null
      setSocket((current) => (current === nextSocket ? null : current))
      nextSocket.disconnect()
    }
  }, [roomCode])

  useEffect(() => {
    if (!isConnected || !htmlContent || presenterLeft || roomEnded) return undefined
    let cancelled = false
    let presenterCheckInFlight = false

    const checkPresenter = async () => {
      if (presenterCheckInFlight) return
      presenterCheckInFlight = true
      const presenterStateRevision = presenterStateRevisionRef.current
      try {
        const res = await fetch(`/api/live/room/${roomCode}`)
        if (!res.ok) return
        const room = await res.json()
        if (cancelled || presenterStateRevision !== presenterStateRevisionRef.current) return
        if (!room.exists) {
          if (!presenterLeftRef.current) setRoomEnded(true)
          setPresenterReconnecting(false)
          return
        }
        if (!presenterLeftRef.current) {
          setPresenterReconnecting(room.presenterConnected === true && room.hasPresenter === false)
        }
      } catch {
        // Socket events remain primary; this poll is only a missed-event fallback.
      } finally {
        presenterCheckInFlight = false
      }
    }

    const interval = setInterval(checkPresenter, 2000)
    checkPresenter()
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [htmlContent, isConnected, presenterLeft, roomCode, roomEnded])

  // Annotation sync — handlers operate on the current slide's stroke bucket.
  const slideIndex = liveState.slideIndex
  const verticalIndex = liveState.verticalIndex

  const handleAnnotationAdd = useCallback(
    (annotation, targetSlideIndex = slideIndex, targetVerticalIndex = verticalIndex) => {
      const bucketKey = getAnnotationBucketKey(targetSlideIndex, targetVerticalIndex)
      setStrokesBySlide((prev) => ({
        ...prev,
        [bucketKey]: [...(prev[bucketKey] || []), annotation],
      }))
    },
    [slideIndex, verticalIndex]
  )

  const handleAnnotationRemove = useCallback(
    (annotationId, targetSlideIndex = slideIndex, targetVerticalIndex = verticalIndex) => {
      const bucketKey = getAnnotationBucketKey(targetSlideIndex, targetVerticalIndex)
      setStrokesBySlide((prev) => ({
        ...prev,
        [bucketKey]: (prev[bucketKey] || []).filter((a) => a.id !== annotationId),
      }))
    },
    [slideIndex, verticalIndex]
  )

  const handleAnnotationsClear = useCallback(
    (targetSlideIndex = slideIndex, targetVerticalIndex = verticalIndex) => {
      const bucketKey = getAnnotationBucketKey(targetSlideIndex, targetVerticalIndex)
      setStrokesBySlide((prev) => ({ ...prev, [bucketKey]: [] }))
    },
    [slideIndex, verticalIndex]
  )

  useAnnotationSync({
    socket,
    slideIndex,
    verticalIndex,
    includeVerticalIndex: true,
    onAnnotationAdd: handleAnnotationAdd,
    onAnnotationRemove: handleAnnotationRemove,
    onAnnotationsClear: handleAnnotationsClear,
  })

  const annotationStrokes = strokesBySlide[getAnnotationBucketKey(slideIndex, verticalIndex)] || []
  const normalizedAnnotationStrokes = annotationStrokes.filter(
    (annotation) => annotation.coordinateSpace === 'normalized'
  )
  const legacyAnnotationStrokes = annotationStrokes.filter(
    (annotation) => annotation.coordinateSpace !== 'normalized'
  )

  const timerMirrorSourceRef = useRef({})
  const timerMirrorIntervalRef = useRef(null)
  const handleTimerStatesChanged = useCallback((states) => {
    timerMirrorSourceRef.current = states
    publishTimerStates(states)
    const needsTick = Object.values(states).some((state) => state.running && state.endedAt)
    if (needsTick && timerMirrorIntervalRef.current === null) {
      timerMirrorIntervalRef.current = setInterval(
        () => publishTimerStates(timerMirrorSourceRef.current),
        100
      )
    } else if (!needsTick && timerMirrorIntervalRef.current !== null) {
      clearInterval(timerMirrorIntervalRef.current)
      timerMirrorIntervalRef.current = null
    }
  }, [])

  const timerStatesRef = useLiveTimerSync(socket, undefined, handleTimerStatesChanged)

  useEffect(
    () => () => {
      clearInterval(timerMirrorIntervalRef.current)
      timerMirrorIntervalRef.current = null
      window.__timerStates = {}
    },
    []
  )

  // Bridge: iframe game renderers emit timer events via postMessage
  useEffect(() => {
    const handler = (event) => {
      if (!socketRef.current?.connected) return
      const [type, data] = event.data || []
      if (type === '__timer-event' && data) {
        socketRef.current.emit(data.event, data.payload)
      }
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [])

  // Expose emit bridge on window for iframe children
  useEffect(() => {
    window.__emitTimerEvent = (event, payload) => {
      if (socketRef.current?.connected) {
        socketRef.current.emit(event, payload)
      }
    }
    return () => {
      delete window.__emitTimerEvent
    }
  }, [])

  if (roomNotFound && !htmlContent && !roomEnded && !presenterLeft) {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-black text-white font-sans">
        <div className="text-center">
          <h2 className="text-2xl mb-2">Room not found</h2>
          <p className="text-text-secondary mb-4">
            {joinError || 'This live session does not exist or has ended.'}
          </p>
          <a href="/" className="text-primary text-sm">
            ← Back to Home
          </a>
        </div>
      </div>
    )
  }

  return (
    <TimerContext.Provider value={timerStatesRef}>
      <div className="w-screen h-screen relative bg-black overflow-hidden">
        {/* Connection status */}
        {!isConnected && !presenterLeft && !roomEnded && (
          <div
            role="status"
            aria-live="polite"
            data-testid="live-connection-status"
            className="absolute top-3 left-3 z-[1000] bg-danger/90 text-white px-3.5 py-1.5 rounded-md text-[13px] font-medium"
          >
            {hasConnected || reconnectAttempt > 0
              ? reconnectAttempt > 0
                ? `Reconnecting to live session (attempt ${reconnectAttempt})...`
                : 'Reconnecting to live session...'
              : 'Connecting to live session...'}
          </div>
        )}

        {presenterReconnecting && !presenterLeft && !roomEnded && (
          <div
            role="status"
            aria-live="polite"
            className="absolute top-3 left-1/2 z-[1000] -translate-x-1/2 rounded-md bg-warning/90 px-3.5 py-1.5 text-[13px] font-medium text-white"
          >
            Presenter reconnecting...
          </div>
        )}

        {/* Waiting for presenter / connection */}
        {!htmlContent && !presenterLeft && !roomEnded && (
          <div className="absolute inset-0 z-[500] flex items-center justify-center bg-black">
            <div className="text-center text-white font-sans">
              <div className="w-12 h-12 rounded-full border-[3px] border-primary-light border-t-primary animate-spin mx-auto mb-4" />
              <h2 className="text-xl mb-2">
                {!isConnected
                  ? hasConnected || reconnectAttempt > 0
                    ? 'Waiting for gateway reconnection...'
                    : 'Connecting to room...'
                  : presenterReconnecting
                    ? 'Waiting for presenter to reconnect...'
                    : 'Waiting for presenter...'}
              </h2>
              <p className="text-text-secondary text-sm">Room: {roomCode}</p>
              {!isConnected && joinError && (
                <p className="text-text-secondary text-xs mt-2">{joinError}</p>
              )}
            </div>
          </div>
        )}

        {/* Viewer count badge & language switcher */}
        {isConnected && !presenterLeft && !roomEnded && htmlContent && (
          <div className="absolute top-3 right-3 z-[1000] flex items-center gap-2">
            <div className="bg-primary/85 text-white px-3 py-1 rounded-full text-xs font-medium backdrop-blur-sm">
              {viewerCount} viewer{viewerCount !== 1 ? 's' : ''}
            </div>
            {availableLanguages.length > 0 && (
              <select
                data-testid="live-viewer-lang-select"
                aria-label="Presentation language"
                value={availableLanguages.includes(selectedLang) ? selectedLang : ''}
                onChange={(event) => {
                  const nextLang = event.target.value
                  selectedLangRef.current = nextLang
                  setSelectedLang(nextLang)
                  socketRef.current?.emit('set-viewer-lang', { lang: nextLang || null })
                }}
                className="ui-coarse-target min-h-6 cursor-pointer rounded-full border border-border-strong bg-surface-1/90 px-2.5 py-0.5 text-xs font-medium text-text-primary backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <option value="">Default</option>
                {availableLanguages.map((langTag) => (
                  <option key={langTag} value={langTag}>
                    {langTag}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {(presenterLeft || roomEnded) && (
          <div className="absolute inset-0 z-[2000] flex items-center justify-center bg-black/80">
            <div className="text-center text-white font-sans">
              <h2 className="text-2xl mb-2">
                {presenterLeft ? 'Presenter has left' : 'Session ended'}
              </h2>
              <p className="text-text-secondary">
                {presenterLeft
                  ? 'The presenter has left this session.'
                  : 'The live session has ended.'}
              </p>
              <a href="/" className="text-primary text-sm">
                ← Back to Home
              </a>
            </div>
          </div>
        )}

        {/* Cursor dot overlay — KEEP inline: dynamic runtime positions */}
        {cursorPos && (
          <div
            style={{
              position: 'absolute',
              left: `${cursorPos.x * 100}%`,
              top: `${cursorPos.y * 100}%`,
              width: 12,
              height: 12,
              borderRadius: '50%',
              background: 'rgba(99,102,241,0.8)',
              border: '2px solid #fff',
              pointerEvents: 'none',
              zIndex: 9999,
              transform: 'translate(-50%, -50%)',
              transition: 'all 0.08s linear',
            }}
          />
        )}

        {/* Laser pointer overlay — KEEP inline: dynamic runtime positions */}
        {laserPos && (
          <div
            style={{
              position: 'absolute',
              left: `${laserPos.x * 100}%`,
              top: `${laserPos.y * 100}%`,
              width: 20,
              height: 20,
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(255,0,0,0.8), rgba(255,0,0,0) 70%)',
              pointerEvents: 'none',
              zIndex: 9999,
              transform: 'translate(-50%, -50%)',
              transition: 'all 0.05s linear',
              boxShadow: '0 0 20px rgba(255,0,0,0.5)',
            }}
          />
        )}

        {/* Black screen overlay */}
        <BlackScreenOverlay
          visible={overlayColor !== null}
          color={overlayColor}
          onDismiss={() => setOverlayColor(null)}
        />

        {/* Annotation overlay — KEEP inline: dynamic SVG paths */}
        {legacyAnnotationStrokes.length > 0 && (
          <svg
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              zIndex: 9998,
            }}
          >
            {legacyAnnotationStrokes.map((a, i) => (
              <path
                key={a.id || i}
                d={a.d}
                stroke={a.color || '#ff0000'}
                strokeWidth={a.strokeWidth || 3}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                opacity={a.type === 'highlighter' ? 0.3 : 1}
              />
            ))}
          </svg>
        )}
        {normalizedAnnotationStrokes.length > 0 && (
          <svg
            data-testid="live-annotation-overlay"
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              zIndex: 9998,
            }}
          >
            {normalizedAnnotationStrokes.map((a, i) => (
              <path
                key={a.id || i}
                d={a.d}
                stroke={a.color || '#ff0000'}
                strokeWidth={a.strokeWidth || 3}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                opacity={a.type === 'highlighter' ? 0.3 : 1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
        )}

        {/* Presentation iframe — renders the full presentation HTML with all resources */}
        <iframe
          ref={handleIframeRef}
          className="w-full h-full border-none block"
          title="Live Presentation"
          sandbox="allow-scripts allow-same-origin"
        />
      </div>
    </TimerContext.Provider>
  )
}
