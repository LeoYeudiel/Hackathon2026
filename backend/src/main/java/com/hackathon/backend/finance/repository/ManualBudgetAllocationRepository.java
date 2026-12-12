package com.hackathon.backend.finance.repository;

import com.hackathon.backend.finance.entity.ManualBudgetAllocationEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ManualBudgetAllocationRepository extends JpaRepository<ManualBudgetAllocationEntity, Long> {

    List<ManualBudgetAllocationEntity> findByWorkspaceIdOrderByIdDesc(String workspaceId);

    boolean existsByWorkspaceId(String workspaceId);
}
