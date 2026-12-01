import { t } from '../i18n/index.js'
import { deceasedLabel } from '../utils/lifeStatus.js'
import SegmentedChoice from './SegmentedChoice.jsx'

export default function LifeStatusChoice({ deceased, sex, onChange, className = '', labelledBy }) {
  const options = [
    { value: false, label: t('En vie') },
    { value: true, label: deceasedLabel(sex) },
  ]
  return <SegmentedChoice options={options} value={Boolean(deceased)} onChange={onChange} className={className} labelledBy={labelledBy} />
}
