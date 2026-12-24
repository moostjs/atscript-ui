// Action @InputForm payloads. One file so the moost-db `getActionForm()`
// endpoint can serialise these schemas alongside the table types.

import { CitiesTable } from './cities'

@meta.label 'Suspend users'
@ui.form.submit.text 'Suspend'
export interface SuspendUsersInput {
    // Not for the user: the caller fills it.
    @ui.form.hidden
    @ui.valueHelp CitiesTable, 'code'
    office?: string

    @meta.label 'Reason'
    @ui.form.placeholder 'Why is this account being suspended?'
    @meta.required 'Reason is required'
    @expect.minLength 4, 'At least 4 characters'
    @expect.maxLength 500
    reason: string

    @meta.label 'Notify user by email'
    @meta.default 'true'
    notifyUser?: boolean
}

@meta.label 'Resend invitation'
@ui.form.submit.text 'Send'
export interface ResendInviteInput {
    @meta.label 'City to start in'
    @ui.valueHelp CitiesTable, 'code'
    city?: string

    @meta.label 'Custom message (optional)'
    @ui.form.placeholder 'Add a personal note to the invitation email…'
    @ui.type 'textarea'
    @expect.maxLength 1000
    customMessage?: string

    @meta.label 'Your password'
    @ui.form.type 'password'
    password?: string
}

@meta.label 'Cancel orders'
export interface CancelOrdersInput {
    @meta.label 'Reason'
    reason: 'customer-request' | 'payment-failed' | 'fraud' | 'out-of-stock' | 'other'

    @meta.label 'Tell'
    tell?: ('sales' | 'finance' | 'warehouse')[]

    @meta.label 'Notes'
    @ui.form.placeholder 'Optional context shown in the audit log'
    @ui.type 'textarea'
    @expect.maxLength 500
    notes?: string

    @meta.label 'Refund the customer'
    @meta.default 'true'
    refund?: boolean
}

@meta.label 'Set priority'
@ui.form.submit.text 'Apply'
export interface SetPriorityInput {
    @meta.label 'Priority'
    priority: 'low' | 'normal' | 'high'
}
