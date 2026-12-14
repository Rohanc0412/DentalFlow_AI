<script setup lang="ts">
import type { getTask } from '~/server/services/staff-operations.service'
import { clinicLocalTime, clinicTimeCandidates } from '~/shared/clinic-time'
import {
  createTaskSchema,
  taskPriorities,
  updateTaskSchema,
} from '~/shared/staff-operations.schema'
import { staffLabel } from '~/shared/staff-navigation'

const props = defineProps<{
  clinicId: string
  timezone: string
  patientId?: string
  assignees: { id: string; name: string }[]
  task?: Awaited<ReturnType<typeof getTask>>
}>()
const emit = defineEmits<{ saved: []; dismiss: [] }>()
const title = ref(props.task?.title ?? '')
const priority = ref(props.task?.priority ?? 'normal')
const status = ref(props.task?.status ?? 'open')
const assignedTo = ref(props.task?.assigned_to ?? '')
const notes = ref(props.task?.notes ?? '')
const due = ref(props.task?.due_at ? clinicLocalTime(props.task.due_at, props.timezone) : '')
const dateError = ref('')
const { pending, error, submit } = useAuthForm()
const workflowOwned = computed(
  () =>
    props.task &&
    ['intake_incomplete', 'intake_review', 'intake_correction', 'extraction_review'].includes(
      props.task.category,
    ),
)

async function save() {
  dateError.value = ''
  const candidates = due.value ? clinicTimeCandidates(due.value, props.timezone) : []
  const original = props.task?.due_at
  const unchanged = original && due.value === clinicLocalTime(original, props.timezone)
  if (due.value && !unchanged && candidates.length !== 1) {
    dateError.value = 'Select a due time that occurs once in the clinic timezone.'
    return
  }
  const body = {
    clinicId: props.clinicId,
    title: title.value,
    priority: priority.value,
    assignedTo: assignedTo.value || null,
    dueAt: unchanged ? original : (candidates[0] ?? null),
    notes: notes.value,
  }
  if (props.task) {
    const task = props.task
    await submit(
      updateTaskSchema,
      { ...body, status: status.value, revision: task.revision },
      async (input) => {
        await $fetch('/api/tasks/' + task.id, { method: 'PATCH', body: input })
        emit('saved')
      },
    )
  } else {
    await submit(createTaskSchema, { ...body, patientId: props.patientId }, async (input) => {
      await $fetch('/api/tasks', { method: 'POST', body: input })
      emit('saved')
    })
  }
}
</script>

<template>
  <form
    aria-label="Task editor"
    class="grid gap-4 rounded-xl border border-default bg-default p-4"
    @submit.prevent="save"
  >
    <h2 class="text-lg font-semibold">{{ task ? 'Edit task' : 'New administrative task' }}</h2>
    <label class="grid gap-1 text-sm"
      >Title
      <UInput
        v-model="title"
        :readonly="!!task && task.category !== 'general'"
        required
        maxlength="120"
      />
    </label>
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="grid min-w-0 gap-1 text-sm"
        >Priority
        <select v-model="priority" class="rounded-md border border-default bg-default p-2">
          <option v-for="value in taskPriorities" :key="value" :value="value">
            {{ staffLabel(value) }}
          </option>
        </select>
      </label>
      <label class="grid min-w-0 gap-1 text-sm"
        >Assignee
        <select v-model="assignedTo" class="rounded-md border border-default bg-default p-2">
          <option value="">Unassigned</option>
          <option v-for="person in assignees" :key="person.id" :value="person.id">
            {{ person.name }}
          </option>
        </select>
      </label>
      <label v-if="task" class="grid min-w-0 gap-1 text-sm"
        >Status
        <select v-model="status" class="rounded-md border border-default bg-default p-2">
          <option v-if="task.status === 'open'" value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option v-if="!workflowOwned && task.status === 'in_progress'" value="completed">
            Completed
          </option>
          <option v-if="!workflowOwned" value="cancelled">Cancelled</option>
        </select>
      </label>
      <label class="grid min-w-0 gap-1 text-sm"
        >Due date and time ({{ timezone }})
        <UInput v-model="due" type="datetime-local" />
      </label>
    </div>
    <p v-if="workflowOwned" class="text-sm text-muted">
      Finalize this task through its linked workflow.
    </p>
    <label class="grid gap-1 text-sm"
      >Administrative notes
      <UTextarea v-model="notes" maxlength="1000" />
    </label>
    <p v-if="dateError || error" role="alert" class="text-sm text-error">
      {{ dateError || error }}
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton :loading="pending" type="submit">Save task</UButton>
      <UButton :disabled="pending" color="neutral" variant="outline" @click="emit('dismiss')"
        >Close editor</UButton
      >
    </div>
  </form>
</template>
