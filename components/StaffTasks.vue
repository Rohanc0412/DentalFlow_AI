<script setup lang="ts">
import type { ClinicMembership } from '~/shared/auth.schema'
import type { getTask, listTasks } from '~/server/services/staff-operations.service'
import { formatClinicTime } from '~/shared/clinic-time'
import { staffLabel, staffLocation } from '~/shared/staff-navigation'
import {
  taskCategories,
  taskListSchema,
  taskPriorities,
  taskStatuses,
  type TaskListInput,
} from '~/shared/staff-operations.schema'

const props = defineProps<{ clinic: ClinicMembership; queue?: boolean }>()
useHead(() => ({ title: `${props.queue ? 'Work queue' : 'Clinic tasks'} | DentalFlow AI` }))
const clinicId = props.clinic.clinicId
const route = useRoute()
const initial = taskListSchema.safeParse({
  clinicId,
  category: route.query.category,
  due: route.query.due,
})
const patientId = computed(() => {
  const parsed = taskListSchema.safeParse({ clinicId, patientId: route.query.patient })
  return parsed.success ? parsed.data.patientId : undefined
})
const filters = reactive<
  Pick<TaskListInput, 'status' | 'priority' | 'category' | 'assignee' | 'due' | 'sort'>
>({
  status: props.queue ? 'active' : undefined,
  category: initial.success ? initial.data.category : undefined,
  due: initial.success ? initial.data.due : undefined,
  sort: 'priority',
})
const page = ref(1)
const dueDay = ref('')
watch(
  filters,
  () => {
    page.value = 1
  },
  { flush: 'sync' },
)
const query = computed(() => ({
  clinicId,
  page: page.value,
  ...filters,
  dueDay: dueDay.value || undefined,
  patientId: patientId.value,
}))
watch(
  [dueDay, patientId],
  () => {
    page.value = 1
  },
  { flush: 'sync' },
)
const { data, pending, error, refresh } = useFetch<Awaited<ReturnType<typeof listTasks>>>(
  props.queue ? '/api/staff/work-queue' : '/api/tasks',
  { query, server: false },
)
const directory = useFetch<{ id: string; name: string }[]>('/api/tasks/assignees', {
  query: { clinicId },
  server: false,
})
const context = useFetch<{ timezone: string }>('/api/appointments/context', {
  query: { clinicId },
  server: false,
})
const timezone = computed(() => context.data.value?.timezone)
const assigneeNames = computed(
  () => new Map(directory.data.value?.map((person) => [person.id, person.name])),
)
const editor = ref(false)
const selected = ref<Awaited<ReturnType<typeof getTask>>>()
const notice = ref('')
const loadError = ref('')
const editing = ref(false)
const refreshing = ref(false)
const live = useAppointmentRealtime(clinicId, refresh, 'operations')

async function refreshTasks() {
  refreshing.value = true
  try {
    await refresh()
  } finally {
    refreshing.value = false
  }
}

function startNew() {
  selected.value = undefined
  editor.value = true
  notice.value = ''
}

async function edit(id: string) {
  if (editing.value) return
  editing.value = true
  notice.value = ''
  loadError.value = ''
  try {
    selected.value = await $fetch('/api/tasks/' + id, { query: { clinicId } })
    if (['completed', 'cancelled'].includes(selected.value?.status ?? '')) {
      loadError.value = 'This task has already closed. Refresh to see the latest status.'
      return
    }
    editor.value = true
  } catch {
    loadError.value = 'The task could not be opened.'
  } finally {
    editing.value = false
  }
}

async function saved() {
  editor.value = false
  notice.value = 'Task saved.'
  await refresh()
}

function workflow(row: Awaited<ReturnType<typeof listTasks>>['records'][number]) {
  if (row.intake_form_id) return staffLocation(props.clinic, 'intake/' + row.intake_form_id)
  if (row.document_id)
    return staffLocation(props.clinic, 'documents', { document: row.document_id })
  if (row.category === 'intake_correction' && row.source_key)
    return staffLocation(
      props.clinic,
      'intake/' + row.source_key.slice('intake-correction:'.length),
    )
  if (row.category === 'notification_failure' && row.source_key) {
    return staffLocation(props.clinic, 'notifications', {
      job: row.source_key.slice('notification:'.length),
    })
  }
  if (row.appointment_id)
    return staffLocation(props.clinic, 'appointments', { visit: row.appointment_id })
  if (row.patient_id) return staffLocation(props.clinic, 'patients/' + row.patient_id)
}
</script>

<template>
  <main class="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-7">
    <SchedulingHeader
      :clinic="clinic"
      :title="queue ? 'Administrative work queue' : 'Administrative tasks'"
    />
    <div class="flex flex-wrap items-center gap-3">
      <UButton v-if="!queue" :disabled="!timezone || !directory.data.value" @click="startNew"
        >New task</UButton
      >
      <UButton variant="outline" :loading="refreshing" @click="refreshTasks">Refresh tasks</UButton>
      <UButton v-if="patientId" :to="staffLocation(clinic, 'tasks')" variant="outline"
        >Clear patient filter</UButton
      >
      <span class="text-sm text-muted">{{
        live === 'live' ? 'Live updates active' : 'Connecting live updates'
      }}</span>
    </div>
    <p v-if="directory.error.value || context.error.value" role="alert" class="text-error">
      The staff directory or clinic timezone could not be loaded.
    </p>
    <p v-if="notice" role="status" class="text-primary">{{ notice }}</p>
    <p v-if="loadError" role="alert" class="text-error">{{ loadError }}</p>
    <StaffTaskEditor
      v-if="editor && timezone"
      :key="selected?.id ?? 'new'"
      :clinic-id="clinicId"
      :timezone="timezone"
      :patient-id="patientId"
      :task="selected"
      :assignees="directory.data.value ?? []"
      @saved="saved"
      @dismiss="editor = false"
    />

    <div class="flex flex-wrap gap-3 surface p-4">
      <label v-if="!queue" class="grid gap-1 text-sm"
        >Status
        <select v-model="filters.status" class="rounded-md border border-default bg-default p-2">
          <option :value="undefined">All statuses</option>
          <option value="active">Active</option>
          <option v-for="item in taskStatuses" :key="item" :value="item">
            {{ staffLabel(item) }}
          </option>
        </select>
      </label>
      <label class="grid gap-1 text-sm"
        >Priority
        <select v-model="filters.priority" class="rounded-md border border-default bg-default p-2">
          <option :value="undefined">Any priority</option>
          <option v-for="item in taskPriorities" :key="item" :value="item">
            {{ staffLabel(item) }}
          </option>
        </select>
      </label>
      <label class="grid gap-1 text-sm"
        >Category
        <select v-model="filters.category" class="rounded-md border border-default bg-default p-2">
          <option :value="undefined">Any category</option>
          <option v-for="item in taskCategories" :key="item" :value="item">
            {{ staffLabel(item) }}
          </option>
        </select>
      </label>
      <label class="grid gap-1 text-sm"
        >Assignee
        <select v-model="filters.assignee" class="rounded-md border border-default bg-default p-2">
          <option :value="undefined">Any assignee</option>
          <option value="mine">Assigned to me</option>
          <option value="unassigned">Unassigned</option>
          <option v-for="person in directory.data.value" :key="person.id" :value="person.id">
            {{ person.name }}
          </option>
        </select>
      </label>
      <label class="grid gap-1 text-sm"
        >Due date
        <select v-model="filters.due" class="rounded-md border border-default bg-default p-2">
          <option :value="undefined">Any due date</option>
          <option value="overdue">Overdue</option>
          <option value="unset">No due date</option>
        </select>
      </label>
      <label class="grid gap-1 text-sm"
        >Due on (clinic date) <UInput v-model="dueDay" type="date"
      /></label>
      <label class="grid gap-1 text-sm"
        >Sort
        <select v-model="filters.sort" class="rounded-md border border-default bg-default p-2">
          <option value="priority">Highest priority</option>
          <option value="due">Earliest due</option>
          <option value="newest">Most recent</option>
        </select>
      </label>
    </div>

    <p v-if="error" role="alert" class="text-error">Tasks could not be loaded.</p>
    <p v-else-if="pending && !data" role="status" class="text-muted">Loading tasks…</p>
    <p v-else-if="!data?.records.length" class="text-muted">No tasks match these filters.</p>
    <ul v-else class="grid gap-2">
      <li
        v-for="task in data.records"
        :key="task.id"
        class="grid gap-3 surface p-4 sm:grid-cols-[minmax(0,1fr)_auto]"
      >
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="break-words font-semibold">{{ task.title }}</h2>
            <UBadge
              variant="soft"
              :color="
                task.priority === 'urgent' || task.priority === 'high' ? 'warning' : 'neutral'
              "
              >{{ staffLabel(task.priority) }}</UBadge
            >
            <UBadge variant="soft">{{ staffLabel(task.status) }}</UBadge>
          </div>
          <p class="mt-1 text-sm text-muted">
            {{ staffLabel(task.category) }} · {{ task.patients?.name ?? 'Clinic task' }} ·
            {{
              task.assigned_to ? (assigneeNames.get(task.assigned_to) ?? 'Assigned') : 'Unassigned'
            }}
          </p>
          <p v-if="timezone" class="mt-1 text-sm">
            Created {{ formatClinicTime(task.created_at, timezone) }} ·
            {{ task.due_at ? 'Due ' + formatClinicTime(task.due_at, timezone) : 'No due date' }}
          </p>
          <p v-if="task.notes" class="mt-1 break-words text-sm">{{ task.notes }}</p>
        </div>
        <div class="flex flex-wrap items-start gap-2">
          <UButton v-if="workflow(task)" :to="workflow(task)" variant="link"
            >Open related record</UButton
          >
          <UButton
            v-if="['open', 'in_progress'].includes(task.status)"
            variant="outline"
            :disabled="editing || !timezone || !directory.data.value"
            @click="edit(task.id)"
            >Edit task</UButton
          >
        </div>
      </li>
    </ul>
    <StaffPagePagination
      :page="page"
      :has-next-page="data?.hasNextPage ?? false"
      :pending="pending"
      @change="page = $event"
    />
  </main>
</template>
