import { NotAssessedText, StaleTag } from './status-tags';

export default { title: 'Academic/StatusTags' };

export const All = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <StaleTag />
      <NotAssessedText />
    </div>
  ),
};
