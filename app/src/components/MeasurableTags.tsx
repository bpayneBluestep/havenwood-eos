import { MEASURABLE_TAGS, type MeasurableTag } from '../../../platform/scorecardModel'

export default function MeasurableTags({ tags }: { tags?: MeasurableTag[] }) {
  if (!tags?.length) return null
  return (
    <div className="measurable-tags">
      {MEASURABLE_TAGS.filter(tag => tags.includes(tag.id)).map(tag => (
        <span className="pill pill--muted" key={tag.id}>{tag.label}</span>
      ))}
    </div>
  )
}
