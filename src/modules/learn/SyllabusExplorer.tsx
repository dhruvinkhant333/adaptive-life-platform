import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Edit2,
  Filter,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { SyllabusTopic, SyllabusUnit } from '../../data/schemas';
import type { HierarchyUnit } from './hooks/useSubjectHierarchy';
import { TopicRow } from './TopicRow';

interface SyllabusExplorerProps {
  subjectId: string;
  units: HierarchyUnit[];
  onAddUnit(): void;
  onEditUnit(unit: SyllabusUnit): void;
  onDeleteUnit(unitId: string): Promise<void>;
  onReorderUnits(unitIds: string[]): Promise<unknown>;
  onAddTopic(unitId: string): void;
  onEditTopic(topic: SyllabusTopic): void;
  onDeleteTopic(topicId: string): Promise<void>;
  onReorderTopics(unitId: string, topicIds: string[]): Promise<unknown>;
  onSelectTopic(topic: SyllabusTopic): void;
  onConfidenceChange(topicId: string, confidence: number): Promise<void>;
  onStartFocus(topic: SyllabusTopic): void;
  onRequestMastery(topic: SyllabusTopic): void;
}

export function SyllabusExplorer({
  subjectId: _subjectId,
  units,
  onAddUnit,
  onEditUnit,
  onDeleteUnit,
  onReorderUnits,
  onAddTopic,
  onEditTopic,
  onDeleteTopic,
  onReorderTopics,
  onSelectTopic,
  onConfidenceChange,
  onStartFocus,
  onRequestMastery,
}: SyllabusExplorerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedUnitIds, setExpandedUnitIds] = useState<Set<string>>(() => {
    // Default to expanding all units
    return new Set(units.map((u) => u.id));
  });

  const toggleUnit = (unitId: string) => {
    setExpandedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) {
        next.delete(unitId);
      } else {
        next.add(unitId);
      }
      return next;
    });
  };

  const expandAll = () => {
    setExpandedUnitIds(new Set(units.map((u) => u.id)));
  };

  const collapseAll = () => {
    setExpandedUnitIds(new Set());
  };

  // Filtered topics calculation
  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return units.map((unit) => {
      const filteredTopics = unit.topics.filter((topic) => {
        // Query filter
        if (q && !topic.title.toLowerCase().includes(q)) {
          return false;
        }
        // Status filter
        if (statusFilter !== 'all') {
          if (statusFilter === 'revision' && topic.masteryState !== 'revision') return false;
          if (statusFilter === 'mastered' && topic.masteryState !== 'mastered') return false;
          if (statusFilter === 'unstarted' && topic.masteryState !== 'not_started') return false;
          if (statusFilter === 'learning' && topic.masteryState !== 'learning') return false;
        }
        return true;
      });

      return {
        ...unit,
        topics: filteredTopics,
        totalTopicsInUnit: unit.topics.length,
      };
    });
  }, [units, searchQuery, statusFilter]);

  const handleMoveUnit = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= units.length) return;
    const newUnits = [...units];
    const [moved] = newUnits.splice(index, 1);
    newUnits.splice(targetIndex, 0, moved);
    await onReorderUnits(newUnits.map((u) => u.id));
  };

  const handleMoveTopic = async (
    unit: HierarchyUnit,
    topicIndex: number,
    direction: 'up' | 'down',
  ) => {
    const targetIndex = direction === 'up' ? topicIndex - 1 : topicIndex + 1;
    if (targetIndex < 0 || targetIndex >= unit.topics.length) return;
    const newTopics = [...unit.topics];
    const [moved] = newTopics.splice(topicIndex, 1);
    newTopics.splice(targetIndex, 0, moved);
    await onReorderTopics(
      unit.id,
      newTopics.map((t) => t.id),
    );
  };

  return (
    <div className="learn-syllabus-explorer">
      {/* Controls & Search Toolbar */}
      <div className="learn-syllabus-toolbar">
        <div className="learn-search-bar">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search syllabus topics…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search syllabus topics"
          />
        </div>

        <div className="learn-filter-group">
          <Filter size={15} aria-hidden="true" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter topics by status"
            className="learn-filter-select"
          >
            <option value="all">All Topics</option>
            <option value="revision">Needs Revision</option>
            <option value="unstarted">Not Started</option>
            <option value="learning">Learning</option>
            <option value="mastered">Mastered</option>
          </select>

          <div className="learn-expand-collapse-btns">
            <button
              type="button"
              className="button tertiary small"
              onClick={expandAll}
              aria-label="Expand all units"
            >
              Expand All
            </button>
            <button
              type="button"
              className="button tertiary small"
              onClick={collapseAll}
              aria-label="Collapse all units"
            >
              Collapse All
            </button>
          </div>

          <button
            type="button"
            className="button primary small"
            onClick={onAddUnit}
            aria-label="Add Unit"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Add Unit</span>
          </button>
        </div>
      </div>

      {/* Empty State when no units exist */}
      {units.length === 0 ? (
        <div className="learn-empty-syllabus" role="status">
          <h3>No syllabus units yet</h3>
          <p>
            Structure your subject syllabus by adding units, modules, or chapters. Then break them
            down into key topics to track mastery.
          </p>
          <button
            type="button"
            className="button primary"
            onClick={onAddUnit}
            aria-label="Add First Unit"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Add First Unit</span>
          </button>
        </div>
      ) : (
        <div className="learn-units-accordion-list">
          {filteredUnits.map((unit, unitIndex) => {
            const isExpanded = expandedUnitIds.has(unit.id);
            const masteredCount = unit.topics.filter((t) => t.masteryState === 'mastered').length;
            const masteryPercent =
              unit.topics.length > 0 ? Math.round((masteredCount / unit.topics.length) * 100) : 0;

            return (
              <section
                key={unit.id}
                className={`learn-unit-accordion ${isExpanded ? 'expanded' : 'collapsed'}`}
                aria-label={`Unit ${unit.unitNumber}: ${unit.title}`}
              >
                {/* Unit Header */}
                <header className="learn-unit-header">
                  <div
                    className="learn-unit-header-start"
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleUnit(unit.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleUnit(unit.id);
                      }
                    }}
                    aria-expanded={isExpanded}
                    aria-label={`Toggle Unit ${unit.unitNumber}: ${unit.title}`}
                  >
                    <span className="learn-unit-chevron" aria-hidden="true">
                      {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                    </span>
                    <span className="learn-unit-badge">Unit {unit.unitNumber}</span>
                    <div className="learn-unit-titles">
                      <h3 className="learn-unit-title">{unit.title}</h3>
                      {unit.description && (
                        <p className="learn-unit-desc">{unit.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="learn-unit-header-end" onClick={(e) => e.stopPropagation()}>
                    {unit.weightage !== null && (
                      <span className="learn-weightage-badge" title="Exam weightage">
                        {unit.weightage}% exam
                      </span>
                    )}

                    <span className="learn-unit-meta">
                      {unit.topics.length} topic{unit.topics.length === 1 ? '' : 's'}
                      {unit.topics.length > 0 && ` (${masteryPercent}% mastered)`}
                    </span>

                    {/* Unit Reordering */}
                    <div className="learn-unit-reorder">
                      <button
                        type="button"
                        className="icon-button small"
                        disabled={unitIndex === 0}
                        onClick={() => void handleMoveUnit(unitIndex, 'up')}
                        title="Move unit up"
                        aria-label={`Move unit ${unit.unitNumber} up`}
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-button small"
                        disabled={unitIndex === units.length - 1}
                        onClick={() => void handleMoveUnit(unitIndex, 'down')}
                        title="Move unit down"
                        aria-label={`Move unit ${unit.unitNumber} down`}
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>

                    {/* Unit Actions */}
                    <button
                      type="button"
                      className="button secondary small"
                      onClick={() => onAddTopic(unit.id)}
                      aria-label={`Add Topic to Unit ${unit.unitNumber}`}
                    >
                      <Plus size={13} aria-hidden="true" />
                      <span>Add Topic</span>
                    </button>
                    <button
                      type="button"
                      className="icon-button small"
                      onClick={() => onEditUnit(unit)}
                      title="Edit unit"
                      aria-label={`Edit unit ${unit.unitNumber}`}
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-button small danger-hover"
                      onClick={() => void onDeleteUnit(unit.id)}
                      title="Delete unit and its topics"
                      aria-label={`Delete unit ${unit.unitNumber}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </header>

                {/* Topics List within Unit */}
                {isExpanded && (
                  <div className="learn-unit-body">
                    {unit.topics.length === 0 ? (
                      <div className="learn-empty-topics" role="status">
                        <p>No topics in this unit matching your filter.</p>
                        <button
                          type="button"
                          className="button tertiary small"
                          onClick={() => onAddTopic(unit.id)}
                          aria-label={`Add First Topic to Unit ${unit.unitNumber}`}
                        >
                          <Plus size={13} aria-hidden="true" />
                          <span>Add first topic to Unit {unit.unitNumber}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="learn-topics-list">
                        {unit.topics.map((topic, topicIndex) => (
                          <div key={topic.id} className="learn-topic-item-wrapper">
                            <TopicRow
                              topic={topic}
                              onSelect={onSelectTopic}
                              onConfidenceChange={onConfidenceChange}
                              onStartFocus={onStartFocus}
                              onEdit={onEditTopic}
                              onDelete={onDeleteTopic}
                              onRequestMastery={onRequestMastery}
                            />
                            {/* Reordering buttons for topic within unit */}
                            <div className="learn-topic-reorder-btns" aria-label="Reorder topic">
                              <button
                                type="button"
                                className="icon-button small"
                                disabled={topicIndex === 0}
                                onClick={() => void handleMoveTopic(unit, topicIndex, 'up')}
                                title="Move topic up"
                                aria-label={`Move topic ${topic.title} up`}
                              >
                                <ChevronUp size={13} />
                              </button>
                              <button
                                type="button"
                                className="icon-button small"
                                disabled={topicIndex === unit.topics.length - 1}
                                onClick={() => void handleMoveTopic(unit, topicIndex, 'down')}
                                title="Move topic down"
                                aria-label={`Move topic ${topic.title} down`}
                              >
                                <ChevronDown size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
