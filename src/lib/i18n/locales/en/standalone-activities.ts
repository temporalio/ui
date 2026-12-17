export const Namespace = 'standalone-activities' as const;

export const Strings = {
  'standalone-activities': 'Standalone Activities',
  'start-standalone-activity': 'Start Standalone Activity',
  'activities-error-querying': 'Error querying activities',
  'activity-query-error-state': 'Error Filtering Activities',
  'activities-plural_one': 'Standalone Activity',
  'activities-plural_other': 'Standalone Activities',
  'all-activities': 'All',
  'running-activities': 'Running',
  'completed-activities': 'Completed',
  'failed-activities': 'Failed',
  'canceled-activities': 'Canceled',
  'terminated-activities': 'Terminated',
  'timed-out-activities': 'Timed Out',
  'empty-state-title': 'No Activities Found',
  'empty-state-description': 'No activities match the current filters.',
  'no-activities-title':
    'This Namespace doesn’t have any Standalone Activities yet.',
  'no-activities-description-part-1-preface': ' are Temporal’s ',
  'job-queue-link': 'job queue',
  'no-activities-description-part-1-postface':
    ' – the simplest way to run durable, retryable tasks on Temporal. Create an Activity function once and invoke it standalone (as a job) or as a step in a Workflow.',
  'no-activities-description-part-2':
    'Standalone Activities come with the durability benefits of Temporal plus declarative retries, deduplication, priority & fairness, and heartbeats with checkpointing for longer running jobs.',
  'no-activities-description-part-3':
    'Get started with a job today and graduate to a Workflow when you need multi-step orchestration, human-in-the-loop, signals, updates, or timers.',
  'get-started-title': 'Get started with your preferred SDK’s code samples',
  'recent-activities': 'Recent Standalone Activities',
  'activity-id': 'Activity ID',
  'run-id': 'Run ID',
  'activity-type': 'Activity Type',
  'task-queue': 'Task Queue',
  duration: 'Duration',
  'last-started-time': 'Last Started Time',
  'activities-table': 'Standalone Activities Table',
  'back-to-activities': 'Back to Standalone Activities',
  'start-activity-like-this-one': 'Start Standalone Activity Like This One',
  'request-cancellation': 'Request Cancellation',
  terminate: 'Terminate',
  'cancel-modal-title': 'Cancel Standalone Activity',
  'cancel-modal-confirmation':
    'Are you sure you want to cancel this standalone activity?',
  'cancel-success': 'Standalone Activity cancellation requested.',
  'terminate-modal-title': 'Terminate Standalone Activity',
  'terminate-modal-confirmation':
    'Are you sure you want to terminate this standalone activity? This action cannot be undone.',
  'terminate-success': 'Standalone Activity terminated.',
  'activity-execution-actions': 'Standalone Activity Actions',
  'standalone-activities-disabled':
    'Standalone Activities are disabled for this Namespace.',
  'standalone-activities-enablement':
    'If you want to enable Standalone Activities globally, please ensure the following values are set in Dynamic Config.',
  'standalone-activities-enablement-per-namespace':
    'If you want to enable Standalone Activities for this namespace only, include the following',
  'form-activity-id-label': 'Activity ID',
  'form-activity-id-required': 'Activity ID is required.',
  'form-task-queue-label': 'Task Queue',
  'form-task-queue-required': 'Task Queue is required.',
  'form-activity-type-label': 'Activity Type',
  'form-activity-type-required': 'Activity Type is required.',
  'form-random-uuid': 'Random UUID',
  'form-options-heading': 'Activity Options',
  'form-options-timeout-hint':
    'Set either Start to Close Timeout or Schedule to Close Timeout.',
  'form-options-timeout-with-handoff-hint':
    'Set either Start to Close Timeout or Schedule to Close Timeout, or set both Start to Async Handoff Timeout and Handoff to Close Timeout in',
  'form-start-to-close-timeout-label': 'Start to Close Timeout',
  'form-start-to-close-timeout-hint':
    'Maximum time an activity is allowed to execute after being picked up by a worker.',
  'form-schedule-to-close-timeout-label': 'Schedule to Close Timeout',
  'form-schedule-to-close-timeout-hint':
    'How long the caller is willing to wait for an activity completion.',
  'form-schedule-to-start-timeout-label': 'Schedule to Start Timeout',
  'form-schedule-to-start-timeout-hint':
    'Maximum time a task can wait for a worker. Defaults to Schedule to Close Timeout.',
  'form-timeout-required':
    'Either "Start to Close Timeout" or "Schedule to Close Timeout" is required.',
  'form-handoff-configuration': 'Async Handoff Configuration',
  'form-handoff-description':
    'Use these async handoff timeouts and policies if you’re handing this Activity off to an external system to complete. Both handoff phase timeouts are required if no other closing timeout is defined.',
  'form-start-to-handoff-hint':
    'How long the Activity will wait for an async handoff confirmation.',
  'form-handoff-to-close-hint':
    'How long the Activity will wait for a response from the external system after handoff.',
  'form-handoff-heartbeat-hint':
    'Maximum permitted time between successful worker heartbeats before the server accepts the handoff.',
  'form-post-handoff-heartbeat-hint':
    'Maximum time between heartbeats after the server accepts the handoff.',
  'form-handoff-timeout-required':
    'Enter a positive duration for both handoff phase timeouts when neither Start to Close nor Schedule to Close is set.',
  'form-handoff-duration-error': 'Enter a duration of zero or more.',
  'form-handoff-retry-policy': 'Handoff Retry Policy',
  'form-handoff-retry-hint':
    'Define a retry policy for your Activity before the server accepts the async handoff.',
  'form-handoff-initial-interval': 'Initial Interval',
  'form-handoff-initial-interval-default-hint':
    'Delay before the first retry. Leave blank or enter 0 to use the Namespace default.',
  'form-handoff-initial-interval-no-delay-hint':
    'Delay before the first retry. Leave blank or enter 0 for no delay.',
  'form-handoff-backoff-coefficient': 'Backoff Coefficient',
  'form-handoff-maximum-interval': 'Maximum Interval',
  'form-retry-maximum-interval-default-hint':
    'Leave blank or enter 0 to use the Namespace default.',
  'form-retry-max-attempts-default-description':
    'Retries stop when this limit is reached, even if time remains. Enter 1 to disable retries. Leave blank or enter 0 to use the Namespace default.',
  'form-handoff-maximum-interval-unlimited-hint':
    'A value of 0 will be interpreted as unlimited.',
  'form-handoff-maximum-attempts': 'Maximum Attempts',
  'form-start-delay-label': 'Start Delay',
  'form-start-delay-hint':
    'Determines the amount of time to wait before initiating an Activity Execution.',
  'form-search-attributes-heading': 'Custom Search Attributes',
  'form-search-attributes-description':
    'Indexed fields used in a List Filter to filter a list of Standalone Activities.',
  'form-user-metadata-heading': 'User Metadata',
  'form-user-metadata-description':
    'Add context to Standalone Activities to help identify and understand its operations.',
  'form-retry-policy-heading': 'Retry Policy',
  'form-heartbeat-timeout-label': 'Heartbeat Timeout',
  'form-heartbeat-timeout-hint':
    'Maximum permitted time between successful worker heartbeats.',
  'form-id-policies-heading': 'Activity ID Policies',
  'form-id-policies-description':
    'ID Reuse Policy controls whether a new Activity can reuse the ID of a closed Activity. ID Conflict Policy controls what happens when an open Activity already uses that ID.',
  'form-id-reuse-policy-label': 'ID Reuse Policy',
  'form-id-conflict-policy-label': 'ID Conflict Policy',
  'form-activity-started': 'Activity execution started.',
  'layout-tabs-label': 'Activity Execution Tabs',
  'layout-details-tab': 'Details',
  'layout-workers-tab': 'Workers',
  'layout-search-attributes-tab': 'Search Attributes',
  'layout-user-metadata-tab': 'User Metadata',
  'current-state': 'Current State',
  'timing-and-progress': 'Timing and Progress',
  health: 'Health',
  'retry-state': 'Retry State',
  'timeout-configuration': 'Timeout Configuration',
  principals: 'Principals',
  'started-by': 'Started By',
  'last-worker': 'Last Worker',
  'closed-by': 'Closed By',
  'start-delay': 'Start Delay',
  worker: 'Worker',
  'run-state': 'Run State',
  'run-state-unspecified': 'Unspecified',
  'run-state-scheduled': 'Scheduled',
  'run-state-started': 'Started',
  'run-state-cancel-requested': 'Cancel Requested',
  'run-state-paused': 'Paused',
  'run-state-pause-requested': 'Pause Requested',
  'run-state-handed-off': 'Waiting for Async Completion',
  attempt: 'Attempt',
  'schedule-time': 'Schedule Time',
  'execution-time': 'Execution Time',
  'last-heartbeat': 'Last Heartbeat',
  'async-handoff-time': 'Async Handoff Time',
  'total-heartbeats': 'Total Heartbeats',
  'heartbeat-timeout': 'Heartbeat Timeout',
  'current-retry-interval': 'Current Retry Interval',
  'next-retry-delay': 'Next Retry Delay',
  'last-attempt-complete-time': 'Last Attempted Complete Time',
  'next-attempt-schedule-time': 'Next Attempt Scheduled Time',
  'schedule-to-start-timeout': 'Schedule to Start Timeout',
  'schedule-to-close-timeout': 'Schedule to Close Timeout',
  'start-to-close-timeout': 'Start to Close Timeout',
  'start-to-handoff-timeout': 'Start to Async Handoff Timeout',
  'handoff-to-close-timeout': 'Handoff to Close Timeout',
  'handoff-heartbeat-timeout': 'Handoff Heartbeat Timeout',
  'last-worker-identity': 'Last Worker Identity',
  'last-failure': 'Last Failure',
  'retry-policy': 'Retry Policy',
  'heartbeat-details': 'Heartbeat Details',
  'activity-input': 'Activity Input',
  'activity-outcome': 'Activity Outcome',
  'cluster-config': 'Cluster Configuration',
  'namespace-config': 'Namespace Configuration',
  header: 'Header',
  priority: 'Priority',
  'priority-key': 'Priority Key',
  'fairness-key': 'Fairness Key',
  'fairness-weight': 'Fairness Weight',
  'pause-activity': 'Pause Activity',
  'unpause-activity': 'Unpause Activity',
  'select-all-activities': 'Select all Standalone Activities',
  'select-activity': 'Select {{activity}}',
  'n-selected': '{{count, number}} selected',
  'all-selected': 'All {{count, number}} selected.',
  'select-all-leading': 'or ',
  'select-all': 'select all {{count, number}} Standalone Activities',
  'select-all-trailing': ' matching your query',
  'batch-cancel-modal-title': 'Cancel Standalone Activities',
  'batch-terminate-modal-title': 'Terminate Standalone Activities',
  'batch-confirmation_one':
    'Are you sure you want to {{action}} one running Standalone Activity?',
  'batch-confirmation_other':
    'Are you sure you want to {{action}} {{count, number}} running Standalone Activities?',
  'batch-operation-confirmation-all':
    'Are you sure you want to {{action}} all Standalone Activities matching the following query? This action cannot be undone.',
  'batch-operation-count-disclaimer':
    'Note: The actual count of Standalone Activities that will be affected is the total number of running Standalone Activities matching this query at the time of clicking "{{action}}".',
  'batch-cancel-all-success':
    'The batch cancel request is processing in the background.',
  'batch-terminate-all-success':
    'The batch terminate request is processing in the background.',
} as const;
