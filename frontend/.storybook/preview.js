import '../src/assets/fonts/fonts.css'
import '../src/index.css'
import '../src/styles/pz.css'

export default {
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    a11y: { test: 'error' },
    controls: { expanded: true },
    options: { storySort: { order: ['Introduction', 'Foundations', 'Components'] } },
  },
  tags: ['autodocs'],
}
