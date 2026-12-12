package com.hackathon.backend.service;

import com.hackathon.backend.dto.UserActivityResponse;
import com.hackathon.backend.model.UserActivity;
import com.hackathon.backend.repository.UserActivityRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserActivityService {

    private final UserActivityRepository activityRepository;

    public UserActivityService(UserActivityRepository activityRepository) {
        this.activityRepository = activityRepository;
    }

    @Transactional
    public void record(String workspaceId, String action, String detail, String device) {
        if (workspaceId == null || workspaceId.isBlank()) {
            return;
        }
        String cleanAction = truncate(action, 150);
        String cleanDetail = truncate(detail, 300);
        String cleanDevice = truncate(device != null && !device.isBlank() ? device : "Web App • AWS FinOps", 120);
        activityRepository.save(new UserActivity(workspaceId.trim(), cleanAction, cleanDetail, cleanDevice));
    }

    @Transactional(readOnly = true)
    public List<UserActivityResponse> getRecentActivity(String workspaceId) {
        if (workspaceId == null || workspaceId.isBlank()) {
            return List.of();
        }
        return activityRepository.findTop20ByWorkspaceIdOrderByCreatedAtDesc(workspaceId.trim()).stream()
                .map(UserActivityResponse::from)
                .toList();
    }

    private String truncate(String value, int maxLen) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        return trimmed.length() <= maxLen ? trimmed : trimmed.substring(0, maxLen);
    }
}
