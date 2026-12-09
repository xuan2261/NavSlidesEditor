import { useId } from 'react'
import { Select, Input, ColorPicker } from '../../components/ui'
import { clampNumber } from '../../utils/number-input'
import { computeMixedValues } from '../../utils/selection-mixed-values'
import MixedValueNotice from './mixed-value-notice'
import FocusedAuthoringTextInput from './focused-authoring-text-input'
import NativePictureProperties from './native-picture-properties'
import { semanticInstance, semanticDefinition } from 'revealjs-shared/src/pptx-semantic-records.js'
import { useUiTranslation } from '../../i18n/ui-locale'
import { getLocalizedObjectFitLabel } from '../../i18n/catalog-labels'

const IMAGE_VISUAL_DEFAULTS = {
  src: '',
  flipH: false,
  flipV: false,
  filterSepia: 0,
  filterBlur: 0,
  objectFit: 'contain',
  filterBrightness: 100,
  filterContrast: 100,
  filterGrayscale: 0,
  filterSaturate: 100,
  borderRadius: 0,
  borderWidth: 0,
  borderColor: '#000000',
}

const IMAGE_RANGES = [
  ['brightness', 'filterBrightness', 'brightness', 200, '%'],
  ['contrast', 'filterContrast', 'contrast', 200, '%'],
  ['grayscale', 'filterGrayscale', 'grayscale', 100, '%'],
  ['saturation', 'filterSaturate', 'saturation', 200, '%'],
  ['sepia', 'filterSepia', 'sepia', 100, '%'],
  ['blur', 'filterBlur', 'blur', 20, 'px'],
  ['roundCorners', 'borderRadius', 'border-radius', 100, 'px'],
]
/** Image source, appearance, accessibility and citation authoring. */

export default function ImageProperties({
  element,
  onUpdate,
  elements = [],
  selectedElementIds = [],
  pptxSemantic,
  slideLocked = false,
}) {
  const { t } = useUiTranslation()
  const mixedId = useId()
  const instance = semanticInstance(pptxSemantic, element.pptxInstanceId)
  const nativePicture = semanticDefinition(pptxSemantic, instance?.definitionId)?.content
    ?.pictureDocument
  const effectiveImages = elements
    .filter((candidate) => candidate.type === 'image')
    .map((candidate) => ({
      ...candidate,
      ...Object.fromEntries(
        Object.entries(IMAGE_VISUAL_DEFAULTS).map(([key, fallback]) => [
          key,
          candidate[key] ?? fallback,
        ])
      ),
    }))
  const mixed = computeMixedValues(effectiveImages, selectedElementIds, [
    'alt',
    'decorative',
    'longDescription',
    ...Object.keys(IMAGE_VISUAL_DEFAULTS),
  ])
  const visualValue = (key) => element[key] ?? IMAGE_VISUAL_DEFAULTS[key]
  const mixedDescription = (key) => (mixed[key]?.isMixed ? `${mixedId}-${key}` : undefined)
  const mixedNotice = (key, label) =>
    locked && mixed[key]?.isMixed ? (
      <span id={`${mixedId}-${key}`} className="text-[11px] text-text-muted">
        {t('common.multipleValues')}
      </span>
    ) : (
      <MixedValueNotice
        id={`${mixedId}-${key}`}
        isMixed={mixed[key]?.isMixed}
        label={label}
        onApply={() => onUpdate({ [key]: visualValue(key) })}
      />
    )
  const locked = element.locked === true
  return (
    <fieldset disabled={locked} className="mb-2.5 min-w-0">
      {nativePicture ? (
        <NativePictureProperties
          key={instance.id}
          element={element}
          document={pptxSemantic}
          slideLocked={slideLocked || selectedElementIds.length > 1}
          onUpdate={onUpdate}
        />
      ) : (
        <>
          <div className="text-[11px] text-text-muted mb-1">{t('properties.image.sourceUrl')}</div>
          <FocusedAuthoringTextInput
            key={`${element.id}-source`}
            data-testid="prop-image-source-url"
            aria-label={t('properties.image.sourceUrl')}
            disabled={locked}
            data-mixed={mixed.src?.isMixed ? 'true' : undefined}
            aria-describedby={mixedDescription('src')}
            value={mixed.src?.isMixed ? '' : visualValue('src')}
            placeholder={
              mixed.src?.isMixed
                ? t('common.multipleValues')
                : t('properties.image.sourcePlaceholder')
            }
            className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs mb-2"
            onChange={(event) => onUpdate({ src: event.target.value })}
          />
          {mixedNotice('src', t('properties.image.sourceNotice'))}
          <div className="grid grid-cols-2 gap-2 mb-2.5">
            {[
              ['flipH', 'horizontal'],
              ['flipV', 'vertical'],
            ].map(([key, direction]) => (
              <div key={key}>
                <label className="flex items-center gap-1.5 text-xs text-text-secondary">
                  <input
                    type="checkbox"
                    data-testid={`prop-image-flip-${direction}`}
                    aria-label={
                      direction === 'horizontal'
                        ? t('properties.image.flipHorizontalAria')
                        : t('properties.image.flipVerticalAria')
                    }
                    disabled={locked}
                    aria-describedby={mixedDescription(key)}
                    data-mixed={mixed[key]?.isMixed ? 'true' : undefined}
                    checked={visualValue(key)}
                    ref={(control) => {
                      if (control) control.indeterminate = mixed[key]?.isMixed === true
                    }}
                    onChange={(event) => onUpdate({ [key]: event.target.checked })}
                  />
                  {direction === 'horizontal'
                    ? t('properties.image.flipHorizontal')
                    : t('properties.image.flipVertical')}
                </label>
                {mixedNotice(
                  key,
                  direction === 'horizontal'
                    ? t('properties.image.flipHorizontalNotice')
                    : t('properties.image.flipVerticalNotice')
                )}
              </div>
            ))}
          </div>
          <div className="text-[11px] text-text-muted mb-1">{t('properties.image.objectFit')}</div>
          <Select
            data-testid="prop-image-object-fit"
            aria-label={t('properties.image.objectFitAria')}
            disabled={locked}
            className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-2.5"
            value={mixed.objectFit?.isMixed ? '' : visualValue('objectFit')}
            aria-describedby={mixedDescription('objectFit')}
            onChange={(e) => onUpdate({ objectFit: e.target.value })}
          >
            {mixed.objectFit?.isMixed && (
              <option value="" disabled>
                {t('common.multipleValues')}
              </option>
            )}
            {['contain', 'cover', 'fill', 'none'].map((v) => (
              <option key={v} value={v}>
                {getLocalizedObjectFitLabel(v, v, t)}
              </option>
            ))}
          </Select>
          {mixedNotice('objectFit', t('properties.image.objectFitNotice'))}
          {IMAGE_RANGES.map(([i18nKey, key, testId, max, unit]) => (
            <div key={key} className="mb-2.5">
              <div className="text-[11px] text-text-muted mb-0.5">
                {t(`properties.image.ranges.${i18nKey}`)}:{' '}
                {mixed[key]?.isMixed ? t('common.multipleValues') : `${visualValue(key)}${unit}`}
              </div>
              <input
                data-testid={`prop-image-${testId}`}
                aria-label={t('properties.image.rangeAria', {
                  metric: t(`properties.image.metricAria.${i18nKey}`),
                })}
                disabled={locked}
                aria-describedby={mixedDescription(key)}
                aria-valuetext={mixed[key]?.isMixed ? t('common.multipleValues') : undefined}
                data-mixed={mixed[key]?.isMixed ? 'true' : undefined}
                type="range"
                className="w-full accent-accent"
                min="0"
                max={max}
                value={visualValue(key)}
                onChange={(e) => {
                  const value = clampNumber(e.target.value, 0, max, null)
                  if (value !== null) onUpdate({ [key]: value })
                }}
              />
              {mixedNotice(
                key,
                t('properties.image.rangeNotice', {
                  metric: t(`properties.image.metricNotice.${i18nKey}`),
                })
              )}
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2 border-t border-border pt-2 mt-1 mb-2.5">
            <div>
              <div className="text-[11px] text-text-muted mb-1">
                {t('properties.image.borderWidth')}
              </div>
              <Input
                data-testid="prop-image-border-width"
                aria-label={t('properties.image.borderWidthAria')}
                className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent"
                type="number"
                min="0"
                max="20"
                step="0.5"
                value={mixed.borderWidth?.isMixed ? '' : visualValue('borderWidth')}
                placeholder={mixed.borderWidth?.isMixed ? t('common.multipleValues') : undefined}
                aria-describedby={mixedDescription('borderWidth')}
                onChange={(e) => {
                  const value = clampNumber(e.target.value, 0, 20, null)
                  if (value === null) return
                  onUpdate({ borderWidth: value })
                }}
              />
              {mixedNotice('borderWidth', t('properties.image.borderWidthNotice'))}
            </div>
            <div>
              <div className="text-[11px] text-text-muted mb-1">
                {t('properties.image.borderColor')}
              </div>
              <ColorPicker
                data-testid="prop-image-border-color"
                aria-label={t('properties.image.borderColorAria')}
                aria-describedby={mixedDescription('borderColor')}
                value={element.borderColor || '#000000'}
                onChange={(e) => onUpdate({ borderColor: e.target.value })}
                className="w-full h-7 border border-border rounded cursor-pointer"
              />
              {mixedNotice('borderColor', t('properties.image.borderColorNotice'))}
            </div>
          </div>
        </>
      )}
      <div className="border-t border-border pt-2 mt-1 mb-2.5">
        <div className="text-[11px] text-text-muted mb-1.5 font-medium">
          {t('properties.image.accessibility')}
        </div>
        <label className="flex items-center gap-1.5 mb-2 cursor-pointer">
          <input
            aria-label={t('properties.image.decorative')}
            data-mixed={mixed.decorative?.isMixed ? 'true' : undefined}
            type="checkbox"
            checked={element.decorative === true}
            disabled={locked}
            onChange={(event) =>
              onUpdate({
                decorative: event.target.checked,
                ...(event.target.checked ? { alt: '', longDescription: '' } : {}),
              })
            }
            className="accent-accent"
          />
          <span className="text-xs text-text-secondary">{t('properties.image.decorative')}</span>
        </label>
        <div className="text-[11px] text-text-muted mb-1">{t('properties.image.altText')}</div>
        <Input
          aria-label={t('properties.image.altTextAria')}
          data-mixed={mixed.alt?.isMixed ? 'true' : undefined}
          disabled={locked || element.decorative === true}
          className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs mb-2"
          value={mixed.alt?.isMixed ? '' : element.alt || ''}
          placeholder={mixed.alt?.isMixed ? '—' : t('properties.image.altTextPlaceholder')}
          onChange={(event) => onUpdate({ alt: event.target.value })}
        />
        <div className="text-[11px] text-text-muted mb-1">
          {t('properties.image.longDescription')}
        </div>
        <textarea
          aria-label={t('properties.image.longDescriptionAria')}
          data-mixed={mixed.longDescription?.isMixed ? 'true' : undefined}
          disabled={locked || element.decorative === true}
          className="w-full min-h-[56px] bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs resize-y"
          value={mixed.longDescription?.isMixed ? '' : element.longDescription || ''}
          placeholder={
            mixed.longDescription?.isMixed ? '—' : t('properties.image.longDescriptionPlaceholder')
          }
          onChange={(event) => onUpdate({ longDescription: event.target.value })}
        />
      </div>
      <div className="border-t border-border pt-2 mt-1">
        <div className="text-[11px] text-text-muted mb-1.5 font-medium">
          {t('properties.image.citation')}
        </div>
        <div className="text-[11px] text-text-muted mb-1">{t('properties.image.citationText')}</div>
        <Input
          data-testid="prop-image-citation-text"
          aria-label={t('properties.image.citationTextAria')}
          className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-2"
          type="text"
          value={element.citationText || ''}
          onChange={(e) => onUpdate({ citationText: e.target.value || null })}
          placeholder={t('properties.image.citationTextPlaceholder')}
        />
        <div className="text-[11px] text-text-muted mb-1">{t('properties.image.citationLink')}</div>
        <Input
          data-testid="prop-image-citation-link"
          aria-label={t('properties.image.citationLinkAria')}
          className="w-full bg-card border border-border text-text-primary px-2.5 py-1.5 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent placeholder:text-text-muted mb-2"
          type="text"
          value={element.citationLink || ''}
          onChange={(e) => onUpdate({ citationLink: e.target.value || null })}
          placeholder="https://..."
        />
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="text-[11px] text-text-muted mb-1">
              {t('properties.image.citationColor')}
            </div>
            <ColorPicker
              data-testid="prop-image-citation-color"
              aria-label={t('properties.image.citationColorAria')}
              value={element.citationColor || '#808080'}
              onChange={(e) => onUpdate({ citationColor: e.target.value })}
              className="w-full h-7 border border-border rounded cursor-pointer"
            />
          </div>
          <div>
            <div className="text-[11px] text-text-muted mb-1">
              {t('properties.image.alignment')}
            </div>
            <Select
              data-testid="prop-image-citation-align"
              aria-label={t('properties.image.alignmentAria')}
              className="w-full bg-card border border-border text-text-primary px-1.5 py-1 rounded-sm text-xs transition-colors focus:outline-none focus:border-accent"
              value={element.citationAlign || 'left'}
              onChange={(e) => onUpdate({ citationAlign: e.target.value })}
            >
              {['left', 'center', 'right'].map((v) => (
                <option key={v} value={v}>
                  {t(`common.${v}`)}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>
    </fieldset>
  )
}
