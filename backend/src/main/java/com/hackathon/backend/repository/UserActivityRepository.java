package com.hackathon.backend.repository;

import com.hackathon.backend.model.UserActivity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserActivityRepository extends JpaRepository<UserActivity, Long> {

    List<UserActivity> findTop20ByWorkspaceIdOrderByCreatedAtDesc(String workspaceId);
}
