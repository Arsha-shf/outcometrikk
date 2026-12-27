import { MeasuredZeroTag, NotAssessedText, StaleTag } from './status-tags';

export default { title: 'Reports/StatusTags' };

export const All = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <MeasuredZeroTag />
      <StaleTag />
      <NotAssessedText />
    </div>
  ),
};
