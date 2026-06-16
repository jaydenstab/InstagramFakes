import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { WorkflowTimeline } from '../components/WorkflowTimeline.jsx';

describe('WorkflowTimeline', () => {
  afterEach(() => {
    cleanup();
  });
  it('shows summary instead of children for complete steps', () => {
    render(
      <WorkflowTimeline
        steps={[
          {
            id: 'done',
            title: 'Done step',
            status: 'complete',
            summary: 'Files loaded',
            children: <div data-testid="child-content">Full UI</div>,
          },
          {
            id: 'active',
            title: 'Active step',
            status: 'active',
            children: <div data-testid="active-content">Active UI</div>,
          },
        ]}
      />,
    );

    expect(screen.getByText('Files loaded')).toBeInTheDocument();
    expect(screen.queryByTestId('child-content')).not.toBeInTheDocument();
    expect(screen.getByTestId('active-content')).toBeInTheDocument();
  });

  it('expands complete steps when header is clicked', () => {
    render(
      <WorkflowTimeline
        steps={[
          {
            id: 'done',
            title: 'Done step',
            status: 'complete',
            summary: 'Files loaded',
            children: <div data-testid="child-content">Full UI</div>,
          },
        ]}
      />,
    );

    expect(screen.queryByTestId('child-content')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Done step/i }));
    expect(screen.getByTestId('child-content')).toBeInTheDocument();
  });

  it('uses accessible step list', () => {
    render(
      <WorkflowTimeline
        steps={[
          { id: 'a', title: 'Step A', status: 'pending' },
          { id: 'b', title: 'Step B', status: 'active' },
        ]}
      />,
    );

    expect(screen.getByRole('list', { name: 'Workflow steps' })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Step B');
  });
});
