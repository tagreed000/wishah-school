-- سياسات أولية. تأكدي من وجود public.is_admin() ومن تفعيل RLS على الجداول.
create policy "Admin read all profiles" on public.profiles for select to authenticated using ((select public.is_admin()));
create policy "Signed-in read announcements" on public.announcements for select to authenticated using (true);
create policy "Admin insert announcements" on public.announcements for insert to authenticated with check ((select public.is_admin()));
create policy "Admin update announcements" on public.announcements for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admin delete announcements" on public.announcements for delete to authenticated using ((select public.is_admin()));
create policy "Signed-in read schedules" on public.weekly_schedules for select to authenticated using (true);
create policy "Admin insert schedules" on public.weekly_schedules for insert to authenticated with check ((select public.is_admin()));
create policy "Admin update schedules" on public.weekly_schedules for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admin delete schedules" on public.weekly_schedules for delete to authenticated using ((select public.is_admin()));
create policy "Signed-in read assignments" on public.assignments for select to authenticated using (true);
create policy "Admin insert assignments" on public.assignments for insert to authenticated with check ((select public.is_admin()));
create policy "Admin update assignments" on public.assignments for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admin delete assignments" on public.assignments for delete to authenticated using ((select public.is_admin()));
