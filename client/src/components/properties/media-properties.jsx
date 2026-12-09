import { useId, useState } from 'react'
import { Input, Select } from '../../components/ui'
import { clampNumber } from '../../utils/number-input'
import { resolveUrlEntry } from '../../utils/url-safety'
import { resolveVideoSrc } from '../../utils/migrate-video-src'
import { computeMixedSource } from '../../utils/selection-mixed-values'
import {
  sanitizeMediaTrackSrc,
  MAX_MEDIA_DESCRIPTION_LENGTH,
  MAX_TRACK_LABEL_LENGTH,
  MAX_TRACK_LANGUAGE_LENGTH,
} from 'revealjs-shared/src/media-accessibility.js'
import MediaPosterInput from './media-poster-input'
import { useMediaTrackDrafts } from './use-media-track-drafts'
import { useUiTranslation } from '../../i18n/ui-locale'
import { getLocalizedObjectFitLabel } from '../../i18n/catalog-labels'
/**
 * Video/Audio media properties: source URL, poster, controls, autoplay, loop, muted.
 */

export default function MediaProperties({ element, onUpdate, elements, selectedElementIds }) {
  const { t } = useUiTranslation()
  const isVideo = element.type === 'video'
  const mediaLabel = isVideo ? t('properties.media.video') : t('properties.media.audio')
  const [trimError, setTrimError] = useState(null)
  const trimErrorId = useId()
  const locked = element.locked === true
  const sourceMixed = computeMixedSource(
    elements || [element],
    selectedElementIds || [element.id]
  ).isMixed
  const { tracks, updateTracks, tracksError } = useMediaTrackDrafts(element, onUpdate)
  const updateNumber = (key, value, min = null, max = null) => {
    const next = clampNumber(value, min, max, null)
    if (next === null) return
    if (key === 'startTime' || key === 'endTime') {
      const start = key === 'startTime' ? next : Number(element.startTime ?? 0)
      const end = key === 'endTime' ? next : Number(element.endTime ?? 0)
      if (end !== 0 && end <= start) {
        setTrimError(key)
        return
      }
      setTrimError(null)
    }
    onUpdate({ [key]: next })
  }

  return (
    <div className="mb-2.5">
      <div className="text-[11px] text-text-muted mb-1">{t('properties.media.sourceUrl')}</div>
      <Input
        aria-label={
          isVideo ? t('properties.media.videoSourceAria') : t('properties.media.audioSourceAria')
        }
        className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-2"
        type="text"
        value={sourceMixed ? '' : isVideo ? resolveVideoSrc(element) : element.src || ''}
        disabled={locked || Boolean(element.pptxInstanceId)}
        data-mixed={sourceMixed ? 'true' : undefined}
        onChange={(e) => {
          const next = resolveUrlEntry(e.target.value, isVideo ? 'video' : 'audio')
          if (next.value || !e.target.value) onUpdate({ src: next.value })
        }}
        placeholder={
          sourceMixed
            ? '—'
            : isVideo
              ? t('properties.media.videoSourcePlaceholder')
              : t('properties.media.audioSourcePlaceholder')
        }
      />
      {isVideo && (
        <>
          <div className="text-[11px] text-text-muted mb-1">
            {t('properties.media.posterImageUrl')}
          </div>
          <MediaPosterInput element={element} onUpdate={onUpdate} />
          <div className="text-[11px] text-text-muted mb-1">{t('properties.media.objectFit')}</div>
          <Select
            aria-label={t('properties.media.videoObjectFitAria')}
            className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-2"
            value={element.objectFit || 'contain'}
            onChange={(e) => onUpdate({ objectFit: e.target.value })}
          >
            {['contain', 'cover', 'fill', 'none'].map((v) => (
              <option key={v} value={v}>
                {getLocalizedObjectFitLabel(v, v, t)}
              </option>
            ))}
          </Select>
        </>
      )}
      <div className="grid grid-cols-3 gap-2 mb-2">
        <div>
          <div className="text-[11px] text-text-muted mb-1">{t('properties.media.startTime')}</div>
          <Input
            data-testid={`prop-${element.type}-start-time`}
            aria-label={t('properties.media.startTimeAria', { media: mediaLabel })}
            aria-invalid={trimError === 'startTime' ? true : undefined}
            aria-describedby={trimError === 'startTime' ? trimErrorId : undefined}
            className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted"
            type="number"
            min="0"
            step="0.1"
            value={element.startTime ?? 0}
            onChange={(e) => updateNumber('startTime', e.target.value, 0)}
          />
        </div>
        <div>
          <div className="text-[11px] text-text-muted mb-1">{t('properties.media.endTime')}</div>
          <Input
            data-testid={`prop-${element.type}-end-time`}
            aria-label={t('properties.media.endTimeAria', { media: mediaLabel })}
            aria-invalid={trimError === 'endTime' ? true : undefined}
            aria-describedby={trimError === 'endTime' ? trimErrorId : undefined}
            className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted"
            type="number"
            min="0"
            step="0.1"
            value={element.endTime ?? 0}
            onChange={(e) => updateNumber('endTime', e.target.value, 0)}
          />
        </div>
        <div>
          <div className="text-[11px] text-text-muted mb-1">
            {t('properties.media.playbackSpeed')}
          </div>
          <Input
            data-testid={`prop-${element.type}-playback-rate`}
            aria-label={t('properties.media.playbackSpeedAria', { media: mediaLabel })}
            className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted"
            type="number"
            min="0.25"
            max="4"
            step="0.25"
            value={element.playbackRate ?? 1}
            onChange={(e) => updateNumber('playbackRate', e.target.value, 0.25, 4)}
          />
        </div>
      </div>
      {trimError && (
        <p id={trimErrorId} role="alert" className="text-[11px] text-red-400 mb-2">
          {t('properties.media.trimError')}
        </p>
      )}
      <label className="block text-[11px] text-text-muted mb-2">
        {t('properties.media.volume')}
        <Input
          aria-label={t('properties.media.volumeAria', { media: mediaLabel })}
          disabled={locked}
          className="w-full bg-card border border-border px-2 py-1 text-xs mt-1"
          type="number"
          min="0"
          max="1"
          step="0.05"
          value={element.volume ?? 1}
          onChange={(event) => updateNumber('volume', event.target.value, 0, 1)}
        />
      </label>
      <div className="flex flex-col gap-1">
        {[
          ['controls', t('properties.media.showControls')],
          ['autoplay', t('properties.media.autoplay')],
          ['loop', t('properties.media.loop')],
          ['muted', t('properties.media.muted')],
        ].map(([key, label]) => (
          <label key={key} className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={key === 'controls' ? element[key] !== false : element[key] || false}
              onChange={(e) => onUpdate({ [key]: e.target.checked })}
              className="accent-accent"
            />
            <span className="text-xs text-text-secondary">{label}</span>
          </label>
        ))}
      </div>
      <div className="border-t border-border pt-2 mt-2">
        <div className="text-[11px] text-text-muted mb-1.5 font-medium">
          {t('properties.media.accessibility')}
        </div>
        <div className="text-[11px] text-text-muted mb-1">{t('properties.media.transcript')}</div>
        <textarea
          aria-label={t('properties.media.transcriptAria')}
          disabled={locked}
          maxLength={MAX_MEDIA_DESCRIPTION_LENGTH}
          className="w-full min-h-[52px] bg-card border border-border text-text-primary px-2 py-1 text-xs resize-y mb-2"
          value={element.transcript || ''}
          onChange={(event) => onUpdate({ transcript: event.target.value })}
        />
        <div className="text-[11px] text-text-muted mb-1">
          {t('properties.media.audioDescription')}
        </div>
        <textarea
          aria-label={t('properties.media.audioDescriptionAria')}
          disabled={locked}
          maxLength={MAX_MEDIA_DESCRIPTION_LENGTH}
          className="w-full min-h-[52px] bg-card border border-border text-text-primary px-2 py-1 text-xs resize-y mb-2"
          value={element.audioDescription || ''}
          onChange={(event) => onUpdate({ audioDescription: event.target.value })}
        />
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] text-text-muted">{t('properties.media.captionTracks')}</span>
          <button
            type="button"
            disabled={locked || tracks.length >= 32}
            className="text-xs text-accent"
            onClick={() =>
              updateTracks([
                ...tracks,
                { src: '', srcLang: '', label: '', kind: 'captions', default: tracks.length === 0 },
              ])
            }
          >
            {t('properties.media.addTrack')}
          </button>
        </div>
        {tracksError && (
          <p role="alert" className="text-[11px] text-red-400">
            {tracksError}
          </p>
        )}
        {tracks.map((track, index) => {
          const safe = sanitizeMediaTrackSrc(track.src)
          const patchTrack = (patch) =>
            updateTracks(
              tracks.map((item, itemIndex) =>
                itemIndex === index
                  ? { ...item, ...patch }
                  : patch.default
                    ? { ...item, default: false }
                    : item
              )
            )
          return (
            <div
              key={index}
              className="border border-border rounded p-1.5 mb-1.5"
              aria-label={t('properties.media.trackLabel', { num: index + 1 })}
            >
              <div className="flex items-center justify-between text-[11px] text-text-muted">
                <span>{t('properties.media.trackLabel', { num: index + 1 })}</span>
                <div>
                  <button
                    type="button"
                    disabled={locked || index === 0}
                    onClick={() => {
                      const next = [...tracks]
                      ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
                      updateTracks(next)
                    }}
                  >
                    {t('common.up')}
                  </button>
                  <button
                    type="button"
                    disabled={locked || index === tracks.length - 1}
                    className="ml-2"
                    onClick={() => {
                      const next = [...tracks]
                      ;[next[index], next[index + 1]] = [next[index + 1], next[index]]
                      updateTracks(next)
                    }}
                  >
                    {t('common.down')}
                  </button>
                  <button
                    type="button"
                    disabled={locked}
                    className="ml-2"
                    onClick={() =>
                      updateTracks(tracks.filter((_, itemIndex) => itemIndex !== index))
                    }
                  >
                    {t('common.remove')}
                  </button>
                </div>
              </div>
              <Input
                aria-label={t('properties.media.trackUrlAria', { num: index + 1 })}
                disabled={locked}
                value={track.src || ''}
                placeholder={t('properties.media.trackUrlPlaceholder')}
                className="w-full mt-1 px-1.5 py-1 text-xs"
                onChange={(event) => {
                  if (element.pptxInstanceId) {
                    patchTrack({ src: event.target.value })
                    return
                  }
                  const next = sanitizeMediaTrackSrc(event.target.value)
                  if (next || !event.target.value) patchTrack({ src: next })
                }}
              />
              {!safe && track.src && (
                <p role="alert" className="text-[11px] text-red-500">
                  {t('properties.media.trackUrlInvalid')}
                </p>
              )}
              <div className="grid grid-cols-3 gap-1 mt-1">
                <Input
                  aria-label={t('properties.media.trackLanguageAria', { num: index + 1 })}
                  disabled={locked}
                  maxLength={MAX_TRACK_LANGUAGE_LENGTH}
                  value={track.srcLang || ''}
                  placeholder={t('properties.media.trackLanguagePlaceholder')}
                  className="px-1.5 py-1 text-xs"
                  onChange={(event) => patchTrack({ srcLang: event.target.value })}
                />
                <Input
                  aria-label={t('properties.media.trackLabelAria', { num: index + 1 })}
                  disabled={locked}
                  maxLength={MAX_TRACK_LABEL_LENGTH}
                  value={track.label || ''}
                  placeholder={t('properties.media.trackLabelPlaceholder')}
                  className="px-1.5 py-1 text-xs"
                  onChange={(event) => patchTrack({ label: event.target.value })}
                />
                <Select
                  aria-label={t('properties.media.trackKindAria', { num: index + 1 })}
                  disabled={locked}
                  value={track.kind || 'captions'}
                  className="px-1 text-xs"
                  onChange={(event) => patchTrack({ kind: event.target.value })}
                >
                  {['captions', 'subtitles', 'descriptions', 'chapters', 'metadata'].map((kind) => (
                    <option key={kind} value={kind}>
                      {t(`catalogs.trackKinds.${kind}`)}
                    </option>
                  ))}
                </Select>
              </div>
              <label className="flex items-center gap-1 text-xs mt-1">
                <input
                  aria-label={t('properties.media.trackDefaultAria', { num: index + 1 })}
                  type="checkbox"
                  disabled={locked}
                  checked={track.default === true}
                  onChange={(event) => patchTrack({ default: event.target.checked })}
                />
                {t('properties.media.defaultTrack')}
              </label>
            </div>
          )
        })}
      </div>
    </div>
  )
}
