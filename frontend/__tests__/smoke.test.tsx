import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'

test('testing environment works', () => {
  render(<button>Send Prompt</button>)
  expect(screen.getByRole('button', { name: /send prompt/i })).toBeInTheDocument()
})
