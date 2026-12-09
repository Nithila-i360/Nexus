export type FieldErrors<TField extends string = string> = Partial<
  Record<TField, string[]>
>;

export interface ActionErrors<TField extends string = string> {
  formErrors: string[];
  fieldErrors: FieldErrors<TField>;
}

export type ActionErrorState<TField extends string = string> = {
  status: 'error';
} & ActionErrors<TField>;

export type ActionState<TData = undefined, TField extends string = string> =
  | { status: 'idle' }
  | { status: 'success'; data: TData }
  | ActionErrorState<TField>;
