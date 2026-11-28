import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { GoeyToastService } from 'goey-toast-angular';
import { CardComponent } from '../../../theme/shared/components/card/card.component';
import { ConfirmationModalComponent } from '../../users/components/confirmation-modal/confirmation-modal.component';
import { SchoolSummaryOption } from '../../users/models/user.model';
import { UserManagementService } from '../../users/services/user-management.service';
import { PortalSessionService } from '../../services/portal-session.service';
import {
  GROUP_TYPE_ALL,
  GROUP_TYPE_OPTIONS,
  GroupEntity,
  PaginatedGroups
} from '../models/group.model';
import { GroupManagementService } from '../services/group-management.service';

/**
 * Groups list (#54): classes, departments and teams of the admin's schools.
 *
 * Shows who created each group and how many members it has, in the table, and links to the roster and the
 * edit form. Platform admins see every school and can filter by it; school admins and content managers see
 * their own schools only (the API scopes it). The actions follow the permissions: read is always there,
 * edit/delete/members only for the holders.
 */
@Component({
  selector: 'app-group-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, CardComponent, ConfirmationModalComponent, NgbDropdownModule],
  templateUrl: './group-list.component.html',
  styleUrls: ['./group-list.component.scss']
})
export class GroupListComponent implements OnInit {
  private readonly groupService = inject(GroupManagementService);
  private readonly userService = inject(UserManagementService);
  private readonly toast = inject(GoeyToastService);
  readonly session = inject(PortalSessionService);

  readonly typeOptions = GROUP_TYPE_OPTIONS;
  readonly GROUP_TYPE_ALL = GROUP_TYPE_ALL;

  readonly groups = signal<GroupEntity[]>([]);
  readonly totalGroups = signal<number>(0);
  readonly totalMembers = signal<number>(0);
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);
  readonly totalPages = signal<number>(1);

  readonly isInitialLoading = signal<boolean>(true);
  readonly isUpdating = signal<boolean>(false);
  readonly errorMessage = signal<string>('');

  readonly searchTerm = signal<string>('');
  readonly selectedType = signal<string>(GROUP_TYPE_ALL);
  readonly selectedSchoolId = signal<string>('');
  readonly schools = signal<SchoolSummaryOption[]>([]);

  /** The group pending deletion, and whether the confirmation is running. */
  readonly groupToDelete = signal<GroupEntity | null>(null);
  readonly isDeleting = signal<boolean>(false);

  readonly canCreate = computed<boolean>(() => this.session.hasPermission('groups:create'));
  readonly canEdit = computed<boolean>(() => this.session.hasPermission('groups:update'));
  readonly canDelete = computed<boolean>(() => this.session.hasPermission('groups:delete'));
  readonly canManageMembers = computed<boolean>(() => this.session.hasPermission('groups:manage_members'));

  private searchDebounceTimer?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.loadSchools();
    this.loadGroups();
  }

  loadGroups(): void {
    if (this.groups().length === 0) {
      this.isInitialLoading.set(true);
    } else {
      this.isUpdating.set(true);
    }
    this.errorMessage.set('');

    this.groupService
      .getGroups({
        page: this.currentPage(),
        limit: this.pageSize(),
        search: this.searchTerm(),
        type: this.selectedType(),
        schoolId: this.selectedSchoolId()
      })
      .subscribe({
        next: (res: PaginatedGroups) => {
          this.groups.set(res.data);
          this.totalGroups.set(res.total);
          this.currentPage.set(res.page);
          this.pageSize.set(res.limit);
          this.totalPages.set(res.totalPages || 1);
          // The member figures come from the page, which is the only place the API reports them.
          this.totalMembers.set(res.data.reduce((sum, group) => sum + (group.memberCount ?? 0), 0));
          this.isInitialLoading.set(false);
          this.isUpdating.set(false);
        },
        error: (error) => {
          this.isInitialLoading.set(false);
          this.isUpdating.set(false);
          const message = this.groupService.extractErrorMessage(error, 'Failed to retrieve groups.');
          this.errorMessage.set(message);
          this.toast.error('Failed to load groups', { description: message });
        }
      });
  }

  /** The school filter is only useful for a platform admin; the API scopes everyone else anyway. */
  loadSchools(): void {
    if (!this.session.isPlatformAdmin()) return;
    this.userService.getSchools().subscribe({
      next: (schools) => this.schools.set(schools),
      error: () => {}
    });
  }

  onSearchChange(term: string): void {
    this.searchTerm.set(term);
    if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer);
    this.searchDebounceTimer = setTimeout(() => {
      this.currentPage.set(1);
      this.loadGroups();
    }, 300);
  }

  clearSearch(): void {
    this.searchTerm.set('');
    this.currentPage.set(1);
    this.loadGroups();
  }

  setTypeFilter(type: string): void {
    if (this.selectedType() === type) return;
    this.selectedType.set(type);
    this.currentPage.set(1);
    this.loadGroups();
  }

  onSchoolFilterChange(schoolId: string): void {
    this.selectedSchoolId.set(schoolId || '');
    this.currentPage.set(1);
    this.loadGroups();
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.currentPage()) return;
    this.currentPage.set(page);
    this.loadGroups();
  }

  changePageSize(size: number): void {
    this.pageSize.set(size);
    this.currentPage.set(1);
    this.loadGroups();
  }

  typeLabel(type: string): string {
    return this.typeOptions.find((option) => option.key === type)?.label ?? (type || '—');
  }

  typeIcon(type: string): string {
    return this.typeOptions.find((option) => option.key === type)?.icon ?? 'ti ti-users-group';
  }

  openDeleteModal(group: GroupEntity, event: Event): void {
    event.stopPropagation();
    this.groupToDelete.set(group);
  }

  closeDeleteModal(): void {
    if (this.isDeleting()) return;
    this.groupToDelete.set(null);
  }

  confirmDelete(): void {
    const group = this.groupToDelete();
    if (!group || this.isDeleting()) return;

    this.isDeleting.set(true);
    this.groupService.deleteGroup(group.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.groupToDelete.set(null);
        this.toast.success('Group deleted', { description: `${group.name} and its memberships were removed.` });
        this.loadGroups();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.groupToDelete.set(null);
        const message = this.groupService.extractErrorMessage(error, 'The group could not be deleted.');
        this.errorMessage.set(message);
        this.toast.error('Delete failed', { description: message });
      }
    });
  }
}
