import { render, screen } from '@testing-library/react';
import App from './App';

describe('App', () => {
  it('renders the main challenge landing page', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /production-shaped url audits/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /run audit/i })).toBeInTheDocument();
    expect(screen.getByText(/architecture document with diagram/i)).toBeInTheDocument();
  });
});
