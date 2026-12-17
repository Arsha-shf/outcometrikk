import * as React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MultiSelectCombobox, SearchableDropdown } from './index';

const OPTIONS = [
  { value: 'grades.export', label: 'grades.export' },
  { value: 'outcomes.view', label: 'outcomes.view' },
  { value: 'grades.release', label: 'grades.release' },
];

describe('MultiSelectCombobox', () => {
  it('supports uncontrolled multi-select, search filtering, keyboard navigation, and clear', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <MultiSelectCombobox
        id="caps"
        label="Capabilities"
        options={OPTIONS}
        defaultValue={['outcomes.view']}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Capabilities' });
    expect(trigger).toHaveTextContent('outcomes.view');

    await user.click(trigger);
    const search = screen.getByRole('searchbox', {
      name: 'Capabilities search',
    });
    expect(search).toHaveFocus();

    await user.type(search, 'grades');
    expect(
      screen.queryByRole('option', { name: 'outcomes.view' }),
    ).not.toBeInTheDocument();

    const exportOpt = screen.getByRole('option', { name: 'grades.export' });
    const releaseOpt = screen.getByRole('option', { name: 'grades.release' });
    exportOpt.focus();
    await user.keyboard('{ArrowDown}');
    expect(releaseOpt).toHaveFocus();

    await user.click(exportOpt);
    expect(onChange).toHaveBeenLastCalledWith([
      'outcomes.view',
      'grades.export',
    ]);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenLastCalledWith([]);

    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});

describe('SearchableDropdown', () => {
  it('filters options by query, supports Enter selection, and updates trigger label', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <SearchableDropdown
        id="assessment-filter"
        aria-label="Assessment view"
        defaultValue="__all__"
        onValueChange={onValueChange}
        options={[
          { value: '__all__', label: 'All assessments', badge: '2' },
          {
            value: 'midterm',
            label: 'Midterm Exam',
            description: 'Written exam',
            badge: '100 pts',
          },
          { value: 'project', label: 'Course Project', badge: '50 pts' },
        ]}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Assessment view' });
    expect(trigger).toHaveTextContent('All assessments');

    await user.click(trigger);
    const search = screen.getByRole('searchbox', {
      name: 'Assessment view search',
    });
    expect(search).toHaveFocus();

    await user.type(search, 'midterm');
    expect(
      screen.queryByRole('option', { name: /Course Project/ }),
    ).not.toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(onValueChange).toHaveBeenCalledWith('midterm');
    expect(trigger).toHaveTextContent('Midterm Exam');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
